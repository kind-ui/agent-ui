import { GenuiError } from "./errors.js";
import { isObject, type Json, own, put } from "./evaluate.js";
import { Binding, Node } from "./nodes.js";
import type { Surface } from "./processor.js";
import type { UrlCheck } from "./url-policy.js";

// Views are keyed by `instanceId`, which is stable across updates, so a block never mounts twice, and a node that
// changes replaces only its own view.

/** A child a block renders: its view's key, and its type, which picks the block. */
export type NodeRef = { readonly key: string; readonly type: string };

/** `@accessibility`, read. */
export type NodeAccessibility = {
  label: string | undefined;
  description: string | undefined;
  live: "polite" | "assertive" | undefined;
  hidden: boolean;
};

export type NodeView = {
  key: string;
  type: string;
  /** The block's props as its reader returns them, or the props themselves for a type without a reader. */
  data: unknown;
  accessibility: NodeAccessibility;
  /** `weight`: how much of its Row or Column it takes. */
  weight: number | undefined;
  /** Why the block can't render: its reader refused its props. */
  error: string | undefined;
};

/**
 * Turns a node's props, with bindings read and children as references, into what its block renders. Throws, with
 * a message for the person, when the props can't render: the block shows an error in its place and the surface
 * reports it.
 */
export type BlockReader = (props: Json, context: BlockReaderContext) => unknown;

/** What a reader checks props with: `urlCheck` is the surface's URL policy, for a URL the catalog doesn't mark. */
export type BlockReaderContext = { urlCheck: UrlCheck };

const refs = new WeakMap<Node, NodeRef>();
const refOf = (node: Node): NodeRef => {
  let ref = refs.get(node);
  if (!ref) {
    ref = { key: node.instanceId, type: node.type };
    refs.set(node, ref);
  }
  return ref;
};

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);

function accessibility(value: unknown): NodeAccessibility {
  const a11y = isObject(value) ? value : {};
  return {
    label: text(a11y.label),
    description: text(a11y.description),
    live: a11y.live === "polite" || a11y.live === "assertive" ? a11y.live : undefined,
    hidden: a11y.hidden === true,
  };
}

export class SurfaceTree {
  nodes: Readonly<Record<string, NodeView>> = {};
  root: NodeRef | undefined;
  /** Runs once the views or the root changed on their own, outside `batch`, with the keys whose views left. */
  onChange: (removed: readonly string[]) => void = () => {};
  private readonly live = new Map<string, Node>();
  private readonly dirty = new Set<string>();
  // A Button holding only an Icon is named by it, so the Icon's change reads the Button again: each Icon's
  // Button, and each Button's Icon.
  private readonly named = new Map<string, string>();
  private readonly icons = new Map<string, string>();
  private rootDirty = true;
  private touched = false;
  private batching = 0;
  private scheduled = false;
  private readonly stop: () => void;

  constructor(
    readonly surface: Surface,
    private readonly readers: Readonly<Record<string, BlockReader>>,
  ) {
    this.stop = surface.onRoot(() => {
      this.rootDirty = true;
      this.changed();
    });
    this.commit();
    this.touched = false;
  }

  /** The live node behind a key. */
  node(key: string): Node | undefined {
    return this.live.get(key);
  }

  /** Runs `change` and takes what it changed at once, without `onChange`; returns the keys whose views left. */
  batch(change: () => void): readonly string[] {
    this.batching++;
    try {
      change();
    } finally {
      this.batching--;
    }
    if (this.batching > 0) return [];
    const removed = this.commit();
    this.touched = false;
    return removed;
  }

  dispose() {
    this.stop();
    this.live.clear();
    this.named.clear();
    this.icons.clear();
  }

  private changed() {
    if (this.batching > 0 || this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      this.flush();
    });
  }

  private flush() {
    const removed = this.commit();
    if (!this.touched) return;
    this.touched = false;
    this.onChange(removed);
  }

  private commit(): readonly string[] {
    const removed: string[] = [];
    let next: Record<string, NodeView> | undefined;
    if (this.rootDirty) {
      this.rootDirty = false;
      const root = this.surface.root;
      if (root) this.watch(root);
      const ref = root?.state === "resolved" ? refOf(root) : undefined;
      if (ref !== this.root) {
        this.root = ref;
        this.touched = true;
      }
    }
    while (this.dirty.size > 0) {
      for (const key of [...this.dirty]) {
        this.dirty.delete(key);
        const node = this.live.get(key);
        next ??= { ...this.nodes };
        if (node) next[key] = this.view(node);
        else if (Object.hasOwn(next, key)) {
          delete next[key];
          removed.push(key);
        }
      }
    }
    if (next) {
      this.nodes = next;
      this.touched = true;
    }
    return removed;
  }

  private watch(node: Node) {
    if (node.state !== "resolved" || node.disposed) return;
    const key = node.instanceId;
    if (this.live.get(key) === node) return;
    this.live.set(key, node);
    this.dirty.add(key);
    const unsubscribe = node.subscribe(() => {
      this.dirty.add(key);
      const button = this.named.get(key);
      if (button) this.dirty.add(button);
      this.changed();
    });
    const forget = node.onDestroyed(() => {
      unsubscribe();
      forget();
      if (this.live.get(key) !== node) return;
      this.live.delete(key);
      this.name(key, undefined);
      const button = this.named.get(key);
      if (button) this.name(button, undefined);
      this.dirty.add(key);
      this.changed();
    });
  }

  private name(button: string, icon: string | undefined) {
    const before = this.icons.get(button);
    if (before === icon) return;
    if (before !== undefined) this.named.delete(before);
    if (icon === undefined) this.icons.delete(button);
    else {
      this.icons.set(button, icon);
      this.named.set(icon, button);
    }
  }

  // A child that isn't resolved yet takes no place.
  private plain(value: unknown): unknown {
    if (value instanceof Binding) return value.value;
    if (value instanceof Node) {
      this.watch(value);
      return value.state === "resolved" ? refOf(value) : null;
    }
    if (typeof value === "function") return true;
    if (Array.isArray(value)) {
      const items = value.map((item) => this.plain(item));
      return value.some((item) => item instanceof Node) ? items.filter((item) => item !== null) : items;
    }
    if (!isObject(value)) return value;
    const out: Json = {};
    for (const [key, each] of Object.entries(value)) put(out, key, this.plain(each));
    return out;
  }

  private view(node: Node): NodeView {
    const props = this.plain(node.props) as Json;
    const raw = this.surface.components.get(node.componentId)?.props;
    const weight = raw?.weight;
    let data: unknown = props;
    let error: string | undefined;
    // A v1.0 component may still carry the bare `accessibility` key its schema doesn't declare (A2UI's transition).
    const declared = this.surface.components.get(node.componentId)?.catalog.components[node.type]?.own;
    const legacy = declared?.includes("accessibility") ? undefined : raw?.accessibility;
    const read = own(this.readers, node.type);
    if (read) {
      try {
        data = read(props, this.surface);
      } catch (caught) {
        error = caught instanceof Error ? caught.message : String(caught);
        data = undefined;
        this.surface.report(
          new GenuiError("ValidationError", `${node.type} '${node.componentId}': ${error}`, "INVALID_PROPS"),
        );
      }
    }
    const child = node.props.child;
    this.name(
      node.instanceId,
      node.type === "Button" && child instanceof Node && child.type === "Icon" ? child.instanceId : undefined,
    );
    return {
      key: node.instanceId,
      type: node.type,
      data,
      accessibility: accessibility(props["@accessibility"] ?? legacy),
      weight: typeof weight === "number" && weight > 0 ? weight : undefined,
      error,
    };
  }
}
