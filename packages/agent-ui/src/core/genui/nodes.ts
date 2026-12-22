import type { CatalogSpec, ComponentSpec, PropKind } from "./catalog.js";
import { GenuiError } from "./errors.js";
import {
  checkMetadata,
  coerce,
  evaluate,
  type Host,
  isObject,
  type Json,
  own,
  put,
  read,
  resolvePath,
  type Scope,
} from "./evaluate.js";
import { Pending, toBoolean, toText, type ValidationResult } from "./functions.js";
import { applyUrlPlan, type UrlPlan } from "./url-marks.js";
import { redactUrl, type UrlCheck } from "./url-policy.js";

// The resolved component tree (`blueprints/features/node_resolution.blueprint.md`): one node per position, whose
// props hold a binding per dynamic property, child nodes, actions and check results, and notify only when they
// change. A placeholder stands in for a component that hasn't arrived, has no catalog entry, or repeats an
// ancestor at the same data scope.

export type Component = {
  id: string;
  type: string;
  catalog: CatalogSpec;
  /** Its properties, without the envelope's `id`, `component` and `@` keys. */
  props: Json;
  accessibility?: unknown;
  checks?: unknown;
  metadata?: Json;
};

export type NodeState = "resolved" | "pending" | "unknown-type" | "cyclic";

export type ActionEvent = {
  name: string;
  surfaceId: string;
  sourceComponentId: string;
  timestamp: string;
  context: Json;
  userMessage?: string;
  catalogId?: string;
  metadata?: Json;
};

const loadFailed = (failure: unknown) =>
  new GenuiError("ExpressionError", `A function's code didn't load: ${String(failure)}`);

/** What a node needs from its surface. */
export interface Tree extends Host {
  readonly catalogId: string | undefined;
  readonly components: ReadonlyMap<string, Component>;
  readonly urlCheck: UrlCheck;
  /** Resolves the node again on the next flush. */
  invalidate(node: Node): void;
  report(error: GenuiError): void;
  warn(code: string, message: string): void;
  dispatch(event: ActionEvent): void;
  write(path: string, value: unknown): void;
  track(node: Node, mounted: boolean): void;
  /** Takes a place for one more node, under the surface's limit; reports it once when there's none. */
  admit(): boolean;
}

/** A dynamic property's current value; `set` exists when it's bound to a data path, and writes there. */
export class Binding {
  readonly set?: (value: unknown) => void;

  constructor(
    readonly value: unknown,
    tree?: Tree,
    readonly path?: string,
  ) {
    if (tree && path !== undefined) this.set = (next) => tree.write(path, next);
  }
}

/** Runs an action; an event goes to the agent, a function call runs here. */
export type NodeAction = (options?: { metadata?: Json }) => void;

const ACCESSIBILITY: PropKind = { props: { label: "string", description: "string", hidden: "boolean" } };
const MAX_TREE_DEPTH = 200;
/** How many nodes a surface mounts at most, whatever its components repeat or its templates expand to. */
export const MAX_NODES = 10_000;
/** How deep a message nests, and how many levels below the root a component graph reaches by default. */
export const MAX_DEPTH = 50;

let created = 0;

/**
 * Runs an action as it fires, in the scope of the component that holds it (node resolution blueprint, "Actions"):
 * an event goes to the agent with its context resolved now; a function call runs here and sends nothing.
 */
export function runAction(
  tree: Tree,
  raw: Json,
  source: { componentId: string; dataPath: string; indexes: readonly number[] },
  metadata?: Json,
  userActivated = true,
) {
  const scope: Scope = {
    host: tree,
    path: source.dataPath,
    indexes: source.indexes,
    catalogId: tree.catalogId,
    userActivated,
  };
  if (isObject(raw.functionCall)) {
    evaluate(raw.functionCall, scope);
    return;
  }
  const event = raw.event;
  if (!isObject(event) || typeof event.name !== "string")
    throw new GenuiError("ValidationError", "An event action needs a name", "INVALID_ACTION");
  const context: Json = {};
  for (const [name, value] of Object.entries(isObject(event.context) ? event.context : {}))
    put(context, name, evaluate(value, scope));
  const action: ActionEvent = {
    name: event.name,
    surfaceId: tree.id,
    sourceComponentId: source.componentId,
    timestamp: new Date().toISOString(),
    context,
  };
  if (event.userMessage !== undefined) {
    const message = evaluate(event.userMessage, scope);
    if (typeof message !== "string")
      throw new GenuiError("ValidationError", "An event's userMessage must be a string", "INVALID_ACTION");
    action.userMessage = message;
  }
  const catalog = tree.components.get(source.componentId)?.catalog.id;
  if (catalog !== undefined && catalog !== tree.catalogId) action.catalogId = catalog;
  if (metadata !== undefined) {
    checkMetadata(metadata, "/metadata");
    action.metadata = metadata;
  }
  tree.dispatch(action);
}

/** What tells two definitions apart for a position: a new type or catalog is a new component. */
export const identityOf = (component: Component | undefined) =>
  component ? `${component.type}\n${component.catalog.id}` : "";

// Props are equal when their values are: nodes and actions by identity, bindings by value and path.
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a instanceof Binding && b instanceof Binding) return a.path === b.path && same(a.value, b.value);
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (a instanceof Node || b instanceof Node || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && same((a as Json)[key], (b as Json)[key]))
  );
}

export class Node {
  /** Unique for this node object's life; a replaced node gets a new one. */
  readonly id = `genui-${++created}`;
  readonly state: NodeState;
  /** The component type, or `Placeholder` for a pending node. */
  readonly type: string;
  readonly identity: string;
  readonly depth: number;
  props: Json = {};
  metadata: Json | undefined;
  disposed = false;
  private readonly listeners = new Set<(props: Json) => void>();
  private readonly metadataListeners = new Set<() => void>();
  private readonly destroyListeners = new Set<() => void>();
  private readonly subscriptions = new Map<string, { unsubscribe(): void }>();
  private readonly actions = new Map<string, NodeAction>();
  private children = new Map<string, Node>();

  constructor(
    readonly tree: Tree,
    readonly componentId: string,
    /** The data scope relative paths resolve against. */
    readonly dataPath: string,
    readonly parent: Node | undefined,
    /** Template indexes of the scope, innermost last. */
    readonly indexes: readonly number[],
    /** Names the component at this scope; distinct among siblings. */
    readonly instanceId: string,
  ) {
    const component = tree.components.get(componentId);
    this.depth = parent ? parent.depth + 1 : 0;
    this.identity = identityOf(component);
    let cyclic = this.depth > MAX_TREE_DEPTH;
    for (let each = parent; each && !cyclic; each = each.parent)
      cyclic = each.componentId === componentId && each.dataPath === dataPath;
    if (!component || cyclic) {
      this.state = component ? "cyclic" : "pending";
      this.type = component?.type ?? "Placeholder";
      if (cyclic)
        tree.report(
          new GenuiError(
            "RecursionError",
            `Cyclic reference to component '${componentId}'`,
            "CYCLIC_REFERENCE",
          ),
        );
    } else {
      this.type = component.type;
      this.metadata = component.metadata;
      this.state = own(component.catalog.components, component.type) ? "resolved" : "unknown-type";
      if (this.state === "unknown-type")
        tree.report(
          new GenuiError(
            "ValidationError",
            `Unknown component type '${component.type}'`,
            "UNKNOWN_COMPONENT_TYPE",
          ),
        );
    }
    this.resolve();
    tree.track(this, true);
  }

  /** Whether this node can stay at a position that now holds `component` at `dataPath`. */
  fits(component: Component | undefined, dataPath: string) {
    return !this.disposed && this.dataPath === dataPath && this.identity === identityOf(component);
  }

  /** Listens for new props. */
  subscribe(listener: (props: Json) => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /** Listens for new envelope metadata. */
  onMetadata(listener: () => void) {
    this.metadataListeners.add(listener);
    return () => void this.metadataListeners.delete(listener);
  }

  /** Listens for this node's disposal. */
  onDestroyed(listener: () => void) {
    this.destroyListeners.add(listener);
    return () => void this.destroyListeners.delete(listener);
  }

  /** The child nodes it mounts. */
  get childNodes(): Node[] {
    return [...this.children.values()];
  }

  /** Takes a new definition of the same type and catalog. */
  update(before: Component, after: Component) {
    if (JSON.stringify(before.metadata) !== JSON.stringify(after.metadata)) {
      this.metadata = after.metadata;
      for (const listener of this.metadataListeners) listener();
    }
    const parts = (component: Component) =>
      JSON.stringify([component.props, component.accessibility, component.checks]);
    if (parts(before) !== parts(after)) this.tree.invalidate(this);
  }

  /** Resolves its props, again after a change, and notifies listeners when they changed. */
  resolve() {
    const component = this.tree.components.get(this.componentId);
    if (this.state !== "resolved" || !component || this.disposed) return;
    const spec = own(component.catalog.components, component.type) as ComponentSpec;
    const reads = new Set<string>();
    const scope: Scope = {
      host: this.tree,
      path: this.dataPath,
      indexes: this.indexes,
      catalogId: this.tree.catalogId,
      reads,
    };
    const mounted = new Map<string, Node>();
    const props: Json = {};
    for (const [key, raw] of Object.entries(component.props))
      put(props, key, this.prop(raw, own(spec.props, key), own(spec.urls?.props, key), scope, mounted, key));
    if (component.accessibility !== undefined)
      props["@accessibility"] = this.prop(
        component.accessibility,
        ACCESSIBILITY,
        undefined,
        scope,
        mounted,
        "@",
      );
    if (spec.checks && component.checks !== undefined)
      Object.assign(props, this.check(component.checks, scope));
    this.follow(reads);
    for (const [key, child] of this.children) if (mounted.get(key) !== child) child.dispose();
    this.children = mounted;
    if (same(this.props, props)) return;
    this.props = props;
    for (const listener of this.listeners) listener(props);
  }

  private prop(
    raw: unknown,
    kind: PropKind | undefined,
    plan: UrlPlan | undefined,
    scope: Scope,
    mounted: Map<string, Node>,
    key: string,
  ): unknown {
    if (kind === undefined) return plan ? this.checkUrls(raw, plan) : raw;
    if (kind === "child")
      return typeof raw === "string" ? this.mount(raw, this.dataPath, this.indexes, mounted, key) : raw;
    if (kind === "children") {
      if (Array.isArray(raw)) {
        const seen = new Map<unknown, number>();
        return raw.map((id) => {
          const count = seen.get(id) ?? 0;
          seen.set(id, count + 1);
          return this.mount(String(id), this.dataPath, this.indexes, mounted, `${key}/${id}#${count}`);
        });
      }
      if (!isObject(raw) || typeof raw.componentId !== "string" || typeof raw.path !== "string") return [];
      const path = resolvePath(raw.path, this.dataPath);
      let items: unknown;
      try {
        items = read(path, scope, false);
      } catch (error) {
        this.tree.report(error as GenuiError);
      }
      const base = path === "/" ? "" : path;
      return Array.isArray(items)
        ? items.map((_, i) =>
            this.mount(
              raw.componentId as string,
              `${base}/${i}`,
              [...this.indexes, i],
              mounted,
              `${key}@${i}`,
            ),
          )
        : [];
    }
    if (kind === "action") return isObject(raw) ? this.action(raw) : raw;
    if (typeof kind === "object") {
      const inner = "items" in kind ? kind.items : kind.props;
      const nested = "items" in kind ? plan?.items : plan;
      // A value that isn't the structure, and a key the structure doesn't declare, still meet the URL plan: a
      // schema may take a URL or an object, and mark `additionalProperties`.
      const each = (item: unknown, at: string) => {
        if (!isObject(item)) return nested ? this.checkUrls(item, nested) : item;
        const out: Json = {};
        for (const [name, value] of Object.entries(item)) {
          const urls = Object.hasOwn(nested?.props ?? {}, name)
            ? own(nested?.props, name)
            : nested?.additional;
          put(out, name, this.prop(value, own(inner, name), urls, scope, mounted, `${at}.${name}`));
        }
        return out;
      };
      if (!("items" in kind)) return each(raw, key);
      if (!Array.isArray(raw)) return plan ? this.checkUrls(raw, plan) : raw;
      return raw.map((item, i) => each(item, `${key}[${i}]`));
    }
    let value: unknown;
    try {
      value = coerce(evaluate(raw, scope), kind);
    } catch (error) {
      // A binding that fails resolves to null; the node and its siblings stay mounted.
      if (error instanceof Pending) this.wait(error);
      else
        this.tree.report(
          error instanceof GenuiError ? error : new GenuiError("ExpressionError", String(error)),
        );
      value = null;
    }
    if (plan) value = this.checkUrls(value, plan);
    const bound = isObject(raw) && typeof raw["@path"] === "string";
    return new Binding(
      value,
      this.tree,
      bound ? resolvePath(raw["@path"] as string, this.dataPath) : undefined,
    );
  }

  private checkUrls(value: unknown, plan: UrlPlan) {
    return applyUrlPlan(value, plan, this.tree.urlCheck, (url, context) =>
      this.tree.warn("URL_BLOCKED", `Blocked ${context} URL ${redactUrl(url)}`),
    );
  }

  private mount(
    id: string,
    dataPath: string,
    indexes: readonly number[],
    mounted: Map<string, Node>,
    key: string,
  ) {
    const existing = this.children.get(key);
    let node = existing;
    if (!node?.fits(this.tree.components.get(id), dataPath) || node.componentId !== id) {
      // Past the limit a position stays empty, so repeated children and templates can't grow the tree without end.
      if (!this.tree.admit()) return null;
      node = new Node(this.tree, id, dataPath, this, indexes, `${this.instanceId}/${key}`);
    }
    mounted.set(key, node);
    return node;
  }

  // One function per action definition, so an unchanged action keeps its identity across updates.
  private action(raw: Json): NodeAction {
    const key = JSON.stringify(raw);
    let action = this.actions.get(key);
    if (!action) {
      action = (options) => {
        try {
          runAction(this.tree, raw, this, options?.metadata);
        } catch (error) {
          // A function still loading runs the action once it's in, with what the data holds then.
          if (error instanceof Pending) {
            error.loading.then(
              () => action?.(options),
              (failure) => this.tree.report(loadFailed(failure)),
            );
            return;
          }
          // A failed action stops; the surface stays mounted and reports it.
          this.tree.report(
            error instanceof GenuiError
              ? error
              : new GenuiError("ExpressionError", String(error), "EXECUTION_ERROR"),
          );
        }
      };
      this.actions.set(key, action);
    }
    return action;
  }

  // Evaluates `@checks` ("Component Validation & Check Rules") into `isValid`, `validationErrors` and
  // `validationResults`.
  private check(rules: unknown, scope: Scope) {
    const results: ValidationResult[] = [];
    let pending = false;
    for (const rule of Array.isArray(rules) ? rules : []) {
      if (!isObject(rule)) continue;
      const message = typeof rule.message === "string" ? rule.message : undefined;
      let outcome: unknown;
      try {
        outcome = evaluate(rule.condition, scope);
      } catch (error) {
        // Not valid until a function still loading can say, and with nothing to say yet.
        if (error instanceof Pending) {
          this.wait(error);
          pending = true;
          continue;
        }
        this.tree.report(error as GenuiError);
        outcome = { valid: false, message: message ?? (error as Error).message };
      }
      const result: ValidationResult =
        isObject(outcome) && typeof outcome.valid === "boolean"
          ? { ...(outcome as ValidationResult) }
          : { valid: toBoolean(outcome) };
      if (result.valid) continue;
      // A rule's message wins over a function's; a bound result's own message wins over the rule's.
      const bound = isObject(rule.condition) && "@path" in rule.condition;
      const text = bound ? (result.message ?? message) : (message ?? result.message);
      if (text !== undefined) result.message = toText(text);
      result.severity ??= "error";
      results.push(result);
    }
    const errors = results.filter((result) => result.severity === "error");
    return {
      isValid: errors.length === 0 && !pending,
      validationErrors: errors.map((result) => result.message),
      validationResults: results,
    };
  }

  // Resolves again once a function's code has loaded; a failed load is reported, and the next resolution tries again.
  private wait({ loading }: Pending) {
    loading.then(
      () => this.tree.invalidate(this),
      (failure) => this.tree.report(loadFailed(failure)),
    );
  }

  // Follows exactly the data paths the last resolution read.
  private follow(reads: Set<string>) {
    for (const [path, subscription] of this.subscriptions) {
      if (reads.has(path)) continue;
      subscription.unsubscribe();
      this.subscriptions.delete(path);
    }
    for (const path of reads)
      if (!this.subscriptions.has(path))
        this.subscriptions.set(
          path,
          this.tree.data.subscribe(path, () => this.tree.invalidate(this)),
        );
  }

  /** Disposes this node and its subtree. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const child of this.children.values()) child.dispose();
    for (const subscription of this.subscriptions.values()) subscription.unsubscribe();
    this.subscriptions.clear();
    this.tree.track(this, false);
    for (const listener of this.destroyListeners) listener();
  }
}
