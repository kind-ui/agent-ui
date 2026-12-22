import { ExpressionParser } from "@a2ui/web_core/expressions";
import { DataModel } from "@a2ui/web_core/state";
import type { CatalogSpec, ComponentSpec, PropKind } from "./catalog.js";
import { fail, GenuiError } from "./errors.js";
import {
  badArgument,
  checkMetadata,
  type Host,
  identifier,
  invalid,
  isObject,
  type Json,
  keysOnly,
  own,
  put,
} from "./evaluate.js";
import { basicFunctions, type GenuiFunction, loadRegex } from "./functions.js";
import { type ActionEvent, type Component, MAX_DEPTH, MAX_NODES, Node, type Tree } from "./nodes.js";
import { createUrlCheck, redactUrl, type UrlCheck } from "./url-policy.js";

// Reads A2UI v1.0 (`specification/v1_0/docs/a2ui_protocol.md`): each message's structure is checked against the
// surface it joins before it changes anything, so a rejected message leaves the surface as it was. The checks need
// no schema validator: component property types are checked by the server that compiles the agent's output.

export const VERSION = "1.0";

/** Which checks of a component graph run. Without a config, only the ones a streaming surface always meets do. */
export type ValidationConfig = {
  allowOrphanComponents?: boolean;
  allowDanglingReferences?: boolean;
  allowMissingRoot?: boolean;
  allowUnknownElements?: boolean;
  /** How many levels below the root the component graph may reach; 50 by default. */
  maxDepth?: number;
};

/** A renderer-to-agent `error` message. */
export type RendererError = {
  version: typeof VERSION;
  error: { code: string; message: string; surfaceId?: string; path?: string };
};

/** A renderer-to-agent `action` message: a button's event. */
export type ActionMessage = { version: typeof VERSION; action: ActionEvent };

export type ProcessorOptions = {
  /** The catalogs surfaces may name, compiled. */
  catalogs: readonly CatalogSpec[];
  validation?: ValidationConfig;
  /** The functions that run here, by name; the basic catalog's by default. */
  functions?: Record<string, GenuiFunction>;
  /** Checks every URL a catalog marks; https media and no embeds by default. */
  urlCheck?: UrlCheck;
  /** A button's event, for the agent. */
  onAction?: (message: ActionMessage) => void;
  /** An error the agent should hear about. */
  onError?: (message: RendererError) => void;
  /** A warning that stays here, such as a blocked URL. */
  onWarning?: (warning: { code: string; surfaceId: string; message: string }) => void;
  /** Opens a URL that `openUrl` allowed. */
  openUrl?: (url: string) => void;
};

const ACTIONS = new Set([
  "createSurface",
  "updateComponents",
  "updateDataModel",
  "deleteSurface",
  "callRendererFunction",
  "agentFunctionResponse",
]);
const LEGACY = new Set(["beginRendering", "surfaceUpdate", "dataModelUpdate"]);
const ENVELOPE = new Set(["id", "component", "@catalogId", "@accessibility", "@metadata", "@checks"]);
const RESERVED = /^@([^@]|$)/;
const POINTER = /^(?:[^~]|~[01])*$/;
const parser = new ExpressionParser();

let structure: typeof import("./structure.js") | undefined;
let structureLoad: Promise<void> | undefined;
/** Loads the component graph checks, which only a `ValidationConfig` or a constrained catalog needs. */
const loadStructure = () =>
  (structureLoad ??= import("./structure.js").then(
    (module) => {
      structure = module;
    },
    (error) => {
      structureLoad = undefined;
      throw error;
    },
  ));

/**
 * Loads the checks that otherwise load on first use: the component graph checks and the regex dialect. Once it
 * settles, `process` applies every message as it's given, and `regex` checks resolve on first evaluation.
 */
export const preloadChecks = () => Promise.all([loadStructure(), loadRegex()]).then(() => undefined);

function pointer(path: unknown, where: string) {
  if (typeof path !== "string" || !POINTER.test(path))
    throw invalid(`Invalid path syntax: '${String(path)}'`, where);
}

// A `ChildList`: component ids, or a template `{ componentId, path }`.
function childList(value: unknown, at: string) {
  if (Array.isArray(value)) return;
  if (!isObject(value) || typeof value.componentId !== "string" || typeof value.path !== "string")
    throw invalid("A child list is an array of ids or a template with a componentId and a path", at);
  keysOnly(value, ["componentId", "path"], at);
  pointer(value.path, `${at}/path`);
}

// How deep a value nests, counted up to one past MAX_DEPTH.
function depthOf(value: unknown, level = 0): number {
  if (typeof value !== "object" || value === null || level > MAX_DEPTH) return level;
  let deepest = level + 1;
  for (const each of Object.values(value)) {
    deepest = Math.max(deepest, depthOf(each, level + 1));
    if (deepest > MAX_DEPTH) break;
  }
  return deepest;
}

/** One surface: its components, data model and resolved tree. */
export class Surface implements Tree, Host {
  readonly data = new DataModel();
  readonly components = new Map<string, Component>();
  readonly sendDataModel: boolean;
  readonly metadata: Json | undefined;
  /** The resolved root, once a `root` component exists. */
  root: Node | undefined;
  private readonly listeners = new Set<() => void>();
  private readonly errors = new Set<(error: GenuiError) => void>();
  private readonly dirty = new Set<Node>();
  private readonly mounted = new Map<string, Set<Node>>();
  private flushing = false;
  private scheduled = false;
  private disposed = false;
  private nodes = 0;
  private full = false;

  constructor(
    readonly processor: Processor,
    readonly id: string,
    readonly catalogId: string | undefined,
    sendDataModel?: boolean,
    metadata?: Json,
  ) {
    this.sendDataModel = sendDataModel === true;
    this.metadata = metadata;
  }

  get functions() {
    return this.processor.functions;
  }

  get urlCheck() {
    return this.processor.urlCheck;
  }

  /** Listens for the root node changing. */
  onRoot(listener: () => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /** Listens for errors raised while resolving the tree. */
  onError(listener: (error: GenuiError) => void) {
    this.errors.add(listener);
    return () => void this.errors.delete(listener);
  }

  catalog(id: string | undefined, fallback: string | undefined, what: string): CatalogSpec {
    const resolved = id ?? fallback;
    if (resolved === undefined)
      throw fail(
        "CatalogError",
        `${what} has no catalogId and surface '${this.id}' has no default catalogId`,
      );
    return this.processor.catalog(resolved, this.id);
  }

  openUrl(url: string) {
    const allowed = this.processor.urlCheck(url, "navigation");
    if (allowed === undefined)
      throw new GenuiError("ExpressionError", `Blocked navigation URL ${redactUrl(url)}`, "URL_BLOCKED");
    this.processor.options.openUrl?.(allowed);
  }

  report(error: GenuiError) {
    error.surfaceId ??= this.id;
    for (const listener of this.errors) listener(error);
    this.processor.report(error);
  }

  warn(code: string, message: string) {
    this.processor.options.onWarning?.({ code, surfaceId: this.id, message });
  }

  dispatch(event: ActionEvent) {
    this.processor.options.onAction?.({ version: VERSION, action: event });
  }

  /** Writes to the data model, as a person's input does, and lets the tree follow. */
  write(path: string, value: unknown) {
    this.data.set(path, value);
    this.flush();
  }

  track(node: Node, mounted: boolean) {
    let nodes = this.mounted.get(node.componentId);
    if (!nodes) {
      nodes = new Set();
      this.mounted.set(node.componentId, nodes);
    }
    if (mounted) nodes.add(node);
    else nodes.delete(node);
    if (!mounted) this.nodes--;
  }

  admit() {
    if (this.nodes < MAX_NODES) {
      this.nodes++;
      this.full = false;
      return true;
    }
    if (!this.full)
      this.report(
        fail(
          "RecursionError",
          `Expanded component tree limit exceeded: the tree expands past ${MAX_NODES} nodes`,
        ),
      );
    this.full = true;
    return false;
  }

  invalidate(node: Node) {
    if (this.disposed) return;
    this.dirty.add(node);
    if (this.scheduled || this.flushing) return;
    this.scheduled = true;
    queueMicrotask(() => this.flush());
  }

  /** Resolves every node that changed since the last flush, parents first. */
  flush() {
    this.scheduled = false;
    if (this.flushing || this.disposed) return;
    this.flushing = true;
    try {
      const component = this.components.get("root");
      if (!this.root?.fits(component, "/")) {
        this.root?.dispose();
        this.root =
          component && this.admit() ? new Node(this, "root", "/", undefined, [], "root") : undefined;
        for (const listener of this.listeners) listener();
      }
      while (this.dirty.size > 0) {
        const nodes = [...this.dirty].sort((a, b) => a.depth - b.depth);
        this.dirty.clear();
        for (const node of nodes) node.resolve();
      }
    } finally {
      this.flushing = false;
    }
  }

  /** Takes a checked batch of components. */
  apply(batch: readonly Component[]) {
    for (const component of batch) {
      const before = this.components.get(component.id);
      this.components.set(component.id, component);
      for (const node of this.mounted.get(component.id) ?? []) {
        if (node.fits(component, node.dataPath) && before && node.state === "resolved")
          node.update(before, component);
        else if (node.parent) this.invalidate(node.parent);
      }
    }
    this.flush();
  }

  /** Removes a component's definition, as a host editing the surface can. */
  remove(id: string) {
    this.components.delete(id);
    for (const node of this.mounted.get(id) ?? []) if (node.parent) this.invalidate(node.parent);
    this.flush();
  }

  dispose() {
    this.disposed = true;
    this.root?.dispose();
    this.root = undefined;
    this.components.clear();
    this.dirty.clear();
    this.data.dispose();
    for (const listener of this.listeners) listener();
  }
}

/** Reads the messages of one or more surfaces. */
export class Processor {
  readonly surfaces = new Map<string, Surface>();
  readonly functions: Record<string, GenuiFunction>;
  readonly urlCheck: UrlCheck;
  /** Settles once the messages that waited for the graph checks to load have been applied. */
  ready: Promise<void> = Promise.resolve();
  private readonly catalogs = new Map<string, CatalogSpec>();
  // Whether a catalog has `allowedParents` or `allowedChildren`, so every batch needs the graph checks.
  private readonly constrained: boolean;
  private readonly waiting: [payload: unknown, config: ValidationConfig | undefined][] = [];

  constructor(readonly options: ProcessorOptions) {
    for (const catalog of options.catalogs) this.catalogs.set(catalog.id, catalog);
    this.functions = options.functions ?? basicFunctions;
    this.urlCheck = options.urlCheck ?? createUrlCheck(undefined);
    this.constrained = options.catalogs.some((catalog) =>
      Object.values(catalog.components).some((spec) => spec.parents || spec.children),
    );
    if (options.validation || this.constrained) loadStructure().catch(() => {});
  }

  /** A catalog by id. Throws a `CatalogError` for one it doesn't have or one of another protocol version. */
  catalog(id: string, surfaceId = ""): CatalogSpec {
    const catalog = this.catalogs.get(id);
    if (catalog?.version === VERSION) return catalog;
    throw fail(
      "CatalogError",
      `Catalog not found: ${id}. ${
        catalog
          ? `Protocol version mismatch: cannot mix catalog '${id}' (v${catalog.version}) with surface version ${VERSION}.`
          : `Catalog '${id}' is not supported by surface '${surfaceId}'.`
      }`,
    );
  }

  /** The renderer's capabilities, for transport metadata. */
  capabilities() {
    const ids = [...this.catalogs.values()]
      .filter((catalog) => catalog.version === VERSION)
      .map((catalog) => catalog.id);
    return { [VERSION]: { supportedCatalogIds: ids } };
  }

  /** The data models of the surfaces created with `sendDataModel`, or `undefined` when there are none. */
  rendererDataModel() {
    const surfaces: Json = {};
    for (const surface of this.surfaces.values())
      if (surface.sendDataModel) put(surfaces, surface.id, structuredClone(surface.data.get("/")));
    return Object.keys(surfaces).length > 0 ? { version: VERSION, surfaces } : undefined;
  }

  report(error: GenuiError) {
    // An empty surfaceId stands for an error no surface owns.
    const report: RendererError["error"] = {
      code: error.code,
      message: error.message,
      surfaceId: error.surfaceId ?? "",
    };
    if (error.path !== undefined) report.path = error.path;
    this.options.onError?.({ version: VERSION, error: report });
  }

  /**
   * Applies a message, an array of them or a `{ messages }` wrapper, in order. Throws a `GenuiError` for the first
   * message that fails its checks, after reporting it; that message changes nothing and the ones after it don't run.
   * While the graph checks a `ValidationConfig` or a constrained catalog needs are loading, payloads wait in order
   * and their errors are only reported; `ready` settles once they've been applied.
   */
  process(payload: unknown, call?: { validation?: ValidationConfig }) {
    const config = call?.validation ?? this.options.validation;
    if (this.waiting.length === 0 && (structure || (!config && !this.constrained)))
      return this.run(payload, config);
    this.waiting.push([payload, config]);
    if (this.waiting.length === 1)
      this.ready = loadStructure().then(
        () => this.drain(),
        (error) => this.drop(error),
      );
  }

  private drain() {
    for (let next = this.waiting.shift(); next; next = this.waiting.shift())
      try {
        this.run(...next);
      } catch {
        // Reported as it failed.
      }
  }

  // A failed load reports each waiting payload; the next payload that needs the checks tries the load again.
  private drop(error: unknown) {
    for (const _ of this.waiting.splice(0))
      try {
        this.report(
          new GenuiError("ValidationError", `The component graph checks didn't load: ${String(error)}`),
        );
      } catch {
        // The host's error listener threw; the rest are still reported.
      }
  }

  private run(payload: unknown, config: ValidationConfig | undefined) {
    const messages =
      isObject(payload) &&
      Array.isArray(payload.messages) &&
      !Object.keys(payload).some((key) => ACTIONS.has(key))
        ? payload.messages
        : Array.isArray(payload)
          ? payload
          : [payload];
    for (const message of messages) {
      let surfaceId: string | undefined;
      try {
        surfaceId = this.apply(message, config);
      } catch (caught) {
        const error =
          caught instanceof GenuiError
            ? caught
            : fail(
                (caught as Error).name === "A2uiDataError" ? "DataError" : "ValidationError",
                String((caught as Error).message),
              );
        if (surfaceId === undefined && isObject(message))
          for (const key of ACTIONS) {
            const body = message[key];
            if (isObject(body) && typeof body.surfaceId === "string") surfaceId = body.surfaceId;
          }
        if (surfaceId !== undefined) error.surfaceId ??= surfaceId;
        this.report(error);
        throw error;
      }
    }
  }

  private apply(message: unknown, config: ValidationConfig | undefined): string | undefined {
    if (!isObject(message)) throw invalid("A message must be an object");
    const keys = Object.keys(message);
    const legacy = keys.find((key) => LEGACY.has(key));
    if (typeof message.version !== "string") throw invalid("Missing required version field", "/version");
    if (message.version !== VERSION)
      throw invalid(`Unsupported protocol version '${message.version}'`, "/version");
    if (legacy)
      throw invalid(`action '${legacy}' is not supported in protocol version ${VERSION}`, `/${legacy}`);
    const actions = keys.filter((key) => ACTIONS.has(key));
    if (actions.length > 1) throw invalid("Message contains multiple conflicting update actions");
    const action = actions[0];
    if (!action) throw invalid("Message has no action");
    keysOnly(message, ["version", action], "");
    const body = message[action];
    // Paths point into the action's body, as error messages report them.
    if (!isObject(body)) throw invalid(`${action} must be an object`);
    if (action === "callRendererFunction" || action === "agentFunctionResponse")
      throw invalid(`${action} is not supported by this renderer`);
    if (typeof body.surfaceId !== "string") throw invalid("surfaceId must be a string", "/surfaceId");
    if (depthOf(message) > MAX_DEPTH)
      throw fail(
        "RecursionError",
        `Global recursion limit exceeded: messages nest at most ${MAX_DEPTH} levels`,
      );
    const id = body.surfaceId;
    if (action === "deleteSurface") {
      keysOnly(body, ["surfaceId"], "");
      this.surfaces.get(id)?.dispose();
      this.surfaces.delete(id);
      return id;
    }
    if (action === "createSurface") return this.create(body, id, config);
    const surface = this.surfaces.get(id);
    if (!surface) throw fail("IntegrityError", `Surface not found for message: ${id}`);
    if (action === "updateComponents") {
      keysOnly(body, ["surfaceId", "components"], "");
      surface.apply(this.check(surface, body.components, config));
      return id;
    }
    keysOnly(body, ["surfaceId", "path", "value"], "");
    if (!("value" in body)) throw invalid("updateDataModel needs a value", "/value");
    const path = body.path ?? "/";
    pointer(path, "/path");
    if (path !== "" && !(path as string).startsWith("/"))
      throw invalid(`Invalid path syntax: '${path}'`, "/path");
    surface.write(path as string, body.value);
    return id;
  }

  private create(body: Json, id: string, config: ValidationConfig | undefined) {
    keysOnly(body, ["surfaceId", "catalogId", "sendDataModel", "components", "dataModel", "metadata"], "");
    if (this.surfaces.has(id)) throw fail("IntegrityError", `Surface '${id}' already exists`);
    const { catalogId, sendDataModel, dataModel, metadata } = body;
    if (catalogId !== undefined) {
      if (typeof catalogId !== "string") throw invalid("catalogId must be a string", "/catalogId");
      this.catalog(catalogId, id);
    }
    if (sendDataModel !== undefined && typeof sendDataModel !== "boolean")
      throw invalid("sendDataModel must be a boolean", "/sendDataModel");
    if (metadata !== undefined) checkMetadata(metadata, "/metadata");
    if (dataModel !== undefined && !isObject(dataModel))
      throw invalid("dataModel must be an object", "/dataModel");
    const surface = new Surface(
      this,
      id,
      catalogId as string | undefined,
      sendDataModel as boolean,
      metadata as Json,
    );
    const batch = body.components === undefined ? [] : this.check(surface, body.components, config);
    // The data model first, one top-level key at a time, so components bind against it on their first resolution.
    // The surface joins only once its data is in, so data the model refuses leaves no surface behind.
    try {
      for (const [key, value] of Object.entries(dataModel ?? {}))
        surface.data.set(`/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`, value);
    } catch (error) {
      surface.dispose();
      throw error;
    }
    this.surfaces.set(id, surface);
    surface.apply(batch);
    return id;
  }

  // Checks a batch against the surface it joins: each component, then the graph it would make.
  private check(surface: Surface, components: unknown, config: ValidationConfig | undefined): Component[] {
    if (!Array.isArray(components) || components.length === 0)
      throw invalid("components must be a non-empty array", "/components");
    const batch = new Map<string, Component>();
    components.forEach((raw, i) => {
      const at = `/components/${i}`;
      const component = this.component(surface, raw, at, config);
      if (batch.has(component.id))
        throw fail("IntegrityError", `Duplicate component ID '${component.id}' in one message`, `${at}/id`);
      batch.set(component.id, component);
    });
    const graph = new Map(surface.components);
    for (const component of batch.values()) graph.set(component.id, component);
    // Where each component of the batch sits in the message, for an error's path.
    const where = new Map([...batch.keys()].map((id, i) => [id, `/components/${i}`]));
    // `process` waits for the graph checks to load whenever a message needs them.
    if (this.constrained) structure?.composition(graph, where);
    if (config) structure?.topology(graph, config);
    return [...batch.values()];
  }

  private component(
    surface: Surface,
    raw: unknown,
    at: string,
    config: ValidationConfig | undefined,
  ): Component {
    if (!isObject(raw)) throw invalid("A component must be an object", at);
    identifier(raw.id, "Component id", `${at}/id`);
    const id = raw.id as string;
    const type = raw.component;
    if (typeof type !== "string" || type === "Surface")
      throw invalid(`Component '${id}' needs a component type`, `${at}/component`);
    identifier(type, "Component type", `${at}/component`);
    // During the move to `@` envelope keys a bare `catalogId`, `metadata`, `accessibility` or `checks` the
    // component's schema doesn't declare is still its envelope key (evolution guide §2.9).
    const envelope: Json = {};
    const consumed = new Set<string>();
    const legacy = (key: string, spec: ComponentSpec | undefined) => {
      const bare = key in raw && !spec?.own?.includes(key);
      if (`@${key}` in raw) {
        if (bare) throw invalid(`Component '${id}' has both @${key} and ${key}`, `${at}/${key}`);
        envelope[key] = raw[`@${key}`];
      } else if (bare) {
        envelope[key] = raw[key];
        consumed.add(key);
      }
    };
    const fallback = surface.catalogId === undefined ? undefined : this.catalogs.get(surface.catalogId);
    legacy("catalogId", own(fallback?.components, type));
    const named = envelope.catalogId;
    if ("catalogId" in envelope && typeof named !== "string")
      throw invalid(`@catalogId of component '${id}' must be a string`, `${at}/@catalogId`);
    let catalog: CatalogSpec;
    try {
      catalog = surface.catalog(named as string | undefined, surface.catalogId, `Component '${id}'`);
    } catch (error) {
      (error as GenuiError).path = at;
      throw error;
    }
    const spec = own(catalog.components, type);
    if (!spec && config && !config.allowUnknownElements)
      throw invalid(`Unknown component type '${type}' in catalog '${catalog.id}'`, `${at}/component`);
    for (const key of ["metadata", "accessibility", "checks"]) legacy(key, spec);
    const props: Json = {};
    for (const [key, value] of Object.entries(raw)) {
      if (ENVELOPE.has(key) || consumed.has(key)) continue;
      if (RESERVED.test(key))
        throw invalid(`Unknown reserved key '${key}'`, `${at}/${key}`, "INVALID_RESERVED_KEY");
      this.dynamic(surface, value, `${at}/${key}`, config);
      if (spec?.props[key] === "children") childList(value, `${at}/${key}`);
      put(props, key, value);
    }
    const component: Component = { id, type, catalog, props };
    if ("accessibility" in envelope) {
      const { accessibility } = envelope;
      if (!isObject(accessibility)) throw invalid("@accessibility must be an object", `${at}/@accessibility`);
      keysOnly(accessibility, ["label", "description", "live", "hidden"], `${at}/@accessibility`);
      this.dynamic(surface, accessibility, `${at}/@accessibility`, config);
      component.accessibility = accessibility;
    }
    if ("checks" in envelope) {
      const { checks } = envelope;
      if (spec && !spec.checks) throw invalid(`Component type '${type}' takes no @checks`, `${at}/@checks`);
      if (!Array.isArray(checks)) throw invalid("@checks must be an array", `${at}/@checks`);
      for (const [i, rule] of checks.entries()) {
        if (!isObject(rule) || !isObject(rule.condition))
          throw invalid("A check needs a condition", `${at}/@checks/${i}`);
        keysOnly(rule, ["condition", "message"], `${at}/@checks/${i}`);
        this.dynamic(surface, rule.condition, `${at}/@checks/${i}/condition`, config);
      }
      component.checks = checks;
    }
    if ("metadata" in envelope) {
      checkMetadata(envelope.metadata, `${at}/@metadata`);
      component.metadata = envelope.metadata as Json;
    }
    return component;
  }

  // Checks every binding and call in a value: their shape, reserved keys, and each call's catalog and arguments.
  private dynamic(surface: Surface, value: unknown, at: string, config: ValidationConfig | undefined) {
    if (Array.isArray(value)) {
      for (const [i, each] of value.entries()) this.dynamic(surface, each, `${at}/${i}`, config);
      return;
    }
    if (!isObject(value)) return;
    if ("@path" in value) {
      keysOnly(value, ["@path"], at);
      pointer(value["@path"], `${at}/@path`);
      return;
    }
    if (!("@call" in value)) {
      for (const [key, each] of Object.entries(value)) {
        if (RESERVED.test(key))
          throw invalid(`Unknown reserved key '${key}'`, `${at}/${key}`, "INVALID_RESERVED_KEY");
        this.dynamic(surface, each, `${at}/${key}`, config);
      }
      return;
    }
    keysOnly(value, ["@call", "args", "catalogId"], at);
    const name = value["@call"];
    const args = value.args ?? {};
    if (!isObject(args)) throw invalid("A call's args must be an object", `${at}/args`);
    if (typeof name === "string" && name.startsWith("@")) {
      if (name !== "@index") throw invalid(`Unknown system function '${name}'`, at);
      if ("catalogId" in value) throw invalid("A system function call names no catalogId", `${at}/catalogId`);
      keysOnly(args, ["offset"], `${at}/args`);
    } else {
      identifier(name, "Function name", `${at}/@call`);
      // `regex` checks patterns with a dialect that loads on first use: start it as the call arrives.
      if (name === "regex") loadRegex().catch(() => {});
      if ("catalogId" in value && typeof value.catalogId !== "string")
        throw invalid("A call's catalogId must be a string", `${at}/catalogId`);
      const catalog = surface.catalog(
        value.catalogId as string | undefined,
        surface.catalogId,
        `Function call '${name}'`,
      );
      const spec = own(catalog.functions, name as string);
      if (!spec) {
        if (config && !config.allowUnknownElements)
          throw invalid(`Unrecognized function '${name}' in catalog '${catalog.id}'`, at);
      } else {
        if (spec.callers === "agentOnly")
          throw invalid(`Function '${name}' is agentOnly and cannot be called by renderer`, at);
        // A literal template that can't parse would fail every time it resolved.
        if (name === "formatString" && typeof args.value === "string")
          try {
            parser.parse(args.value);
          } catch (error) {
            throw invalid((error as Error).message, `${at}/args/value`);
          }
        if (config) {
          const bad = badArgument(spec, args);
          if (bad) throw invalid(`Function '${name}' ${bad[1]}`, `${at}/args/${bad[0]}`);
          if (spec.closed)
            for (const arg of Object.keys(args))
              if (!(arg in spec.args))
                throw invalid(`Function '${name}' takes no argument '${arg}'`, `${at}/args/${arg}`);
        }
      }
    }
    for (const [key, each] of Object.entries(args)) this.dynamic(surface, each, `${at}/args/${key}`, config);
  }
}
