import {
  type NodeRef,
  type SurfaceAction,
  type SurfaceApi,
  type SurfaceOptions,
  type SurfaceState,
  surfacePrimitive,
} from "@kind-ui/agent-ui/experimental/genui/surface";
import type { ActionDetails } from "@ui-sdk/core";
import { createParts, type UiActionDetail, wrappedButton, wrappedChild } from "@ui-sdk/web";
import type { AttributeProperties, UiElement } from "@ui-sdk/web/events";
import { defineMarkdown } from "../markdown.js";
import { defineTypingIndicator } from "../typing-indicator.js";
import { basicBlocks, defineBasicBlocks } from "./blocks.basic.js";

/** A block's element for one node, and how it shows the node's newest view. */
export type SurfaceDrawn = { element: ChildNode; update: (state: SurfaceState) => void };

/** What a block draws with: the surface's api and state, and the elements of the nodes inside it. */
export type SurfaceDrawing = {
  api: SurfaceApi;
  state: () => SurfaceState;
  /** Puts the elements of `nodes` into `parent` in order, before `before`, and takes other nodes' out of it. */
  place: (parent: Element, nodes: readonly (NodeRef | null)[], before?: Node | null) => void;
};

/**
 * Draws a block for the node `key`: its element, which the surface keeps for the node's life, and an `update` the
 * surface calls before the element joins the page and again whenever the node's view or its own entries in the
 * surface's state change, or the read-only flag does. `basicBlocks` draws the basic catalog.
 */
export type SurfaceBlock = (key: string, drawing: SurfaceDrawing) => SurfaceDrawn;
export type SurfaceBlocks = Readonly<Record<string, SurfaceBlock>>;

type Movable = Element & { moveBefore?: (node: Node, child: Node | null) => void };

/** An element made from its tag, attributes and children. */
export function element(
  tag: string,
  attributes: Record<string, string> = {},
  ...children: (Node | string)[]
) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  el.append(...children);
  return el;
}

/** Sets an attribute, or removes it when `value` is `undefined`. */
export function attribute(el: Element, name: string, value: string | undefined): void {
  if (value === undefined) el.removeAttribute(name);
  else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

/** Sets a property of a UI SDK element when it differs. */
export function write(el: Element, key: string, value: unknown): void {
  const target = el as Element & Record<string, unknown>;
  if (target[key] !== value) target[key] = value;
}

export function text(el: Element, value: string): void {
  if (el.textContent !== value) el.textContent = value;
}

/** A part's element for the node `key`. */
export const part = (tag: string, key: string): HTMLElement => element(tag, { value: key });

/** A part's element for the node `key`, and the native element inside it that the part binds. */
export function wrappedPart(tag: string, key: string, native: string): [HTMLElement, HTMLElement] {
  const inner = document.createElement(native);
  return [element(tag, { value: key }, inner), inner];
}

/** Puts `children` into `parent` in order, before `before`, moving only those out of place. */
export function arrange(parent: Element, children: readonly ChildNode[], before: Node | null = null): void {
  for (let index = children.length - 1; index >= 0; index--) {
    const child = children[index] as ChildNode;
    if (child.parentNode !== parent || child.nextSibling !== before) {
      // `moveBefore` keeps focus and a playing video where the browser has it; `insertBefore` resets them.
      const movable = parent as Movable;
      if (movable.moveBefore && child.isConnected && parent.isConnected) movable.moveBefore(child, before);
      else parent.insertBefore(child, before);
    }
    before = child;
  }
}

const ERROR_TEXT = "This part couldn't be shown.";

const errorBlock: SurfaceBlock = (key) => {
  const el = part("kind-surface-error", key);
  el.textContent = ERROR_TEXT;
  return { element: el, update: () => {} };
};

// A type without a block draws nothing, as React's Surface does, but holds the node's place.
const nothing: SurfaceBlock = () => ({ element: document.createComment(""), update: () => {} });

type Instance = { api: unknown; get(): unknown; subscribe(listener: () => void): () => void };
type Entry = { kind: string; inputs: unknown[]; drawn: SurfaceDrawn };

const hasOwn = <Value>(record: Readonly<Record<string, Value>>, key: string) =>
  Object.hasOwn(record, key) ? record[key] : undefined;

const inputsOf = (state: SurfaceState, key: string) => [
  hasOwn(state.nodes, key),
  state.touched.includes(key),
  hasOwn(state.queries, key),
  hasOwn(state.locals, key),
  state.opened.includes(key),
  state.readOnly,
];
const kindOf = (state: SurfaceState, key: string) => {
  const view = hasOwn(state.nodes, key);
  return view === undefined ? "" : view.error !== undefined ? "error" : view.type;
};

/** One element per node, made once and kept by key; a node whose view didn't change isn't touched. */
function createDrawing(host: KindSurfaceElement, root: HTMLElement, instance: Instance) {
  const api = instance.api as SurfaceApi;
  const entries = new Map<string, Entry>();
  const nodeElements = new WeakSet<ChildNode>();
  let state = instance.get() as SurfaceState;
  const pending = element(
    "kind-surface-pending",
    {},
    element("kind-typing-indicator", { label: "Generating" }),
  );

  const create = (key: string, kind: string) => {
    const blocks = host.blocks ?? basicBlocks;
    const block =
      kind === "error"
        ? errorBlock
        : kind && Object.hasOwn(blocks, kind)
          ? (blocks[kind] as SurfaceBlock)
          : nothing;
    const drawn = block(key, drawing);
    const before = entries.get(key);
    entries.set(key, { kind, inputs: inputsOf(state, key), drawn });
    nodeElements.add(drawn.element);
    drawn.update(state);
    if (before) {
      before.drawn.element.replaceWith(drawn.element);
      nodeElements.delete(before.drawn.element);
    }
    return drawn.element;
  };

  const drawing: SurfaceDrawing = {
    api,
    state: () => state,
    place: (parent, nodes, before = null) => {
      const children = nodes.flatMap((node) =>
        node ? [entries.get(node.key)?.drawn.element ?? create(node.key, kindOf(state, node.key))] : [],
      );
      const wanted = new Set(children);
      for (const child of [...parent.childNodes])
        if (nodeElements.has(child) && !wanted.has(child)) child.remove();
      arrange(parent, children, before);
    },
  };

  let generation = state.generation;
  const draw = () => {
    state = instance.get() as SurfaceState;
    // A surface that started over draws every block again, so none keeps what the last one's held.
    if (state.generation !== generation) {
      generation = state.generation;
      clear();
      entries.clear();
    }
    for (const [key, entry] of entries) {
      if (!Object.hasOwn(state.nodes, key)) {
        entry.drawn.element.remove();
        nodeElements.delete(entry.drawn.element);
        entries.delete(key);
        continue;
      }
      const kind = kindOf(state, key);
      if (kind !== entry.kind) {
        create(key, kind);
        continue;
      }
      const inputs = inputsOf(state, key);
      if (inputs.every((input, index) => input === entry.inputs[index])) continue;
      entry.inputs = inputs;
      entry.drawn.update(state);
    }
    if (state.streaming) arrange(root, [pending]);
    else pending.remove();
    drawing.place(root, [state.root ?? null], state.streaming ? pending : null);
  };

  const clear = () => {
    for (const entry of entries.values()) entry.drawn.element.remove();
    pending.remove();
  };
  return { instance, draw, clear };
}

const drawings = new WeakMap<HTMLElement, ReturnType<typeof createDrawing>>();

const block = (tag: string) => ({ tag, display: "block" as const });
// Media and buttons bind the native element inside their part, which keeps its own behavior.
const wraps = (tag: string, native: string) => ({
  tag,
  target: wrappedChild(native),
  display: "contents" as const,
});

/**
 * `<kind-surface>` renders a generated answer from an A2UI surface's messages: set `data` (`{ messages }`), and
 * `blocks` for catalogs beyond the basic one, as properties. A button's event fires `surfaceaction` with the action as
 * `detail.value`: call `event.detail.waitUntil(promise)` to keep every button waiting until the reply ends. Errors the
 * agent should hear about fire `surfaceerror`.
 */
export function defineSurface(): void {
  if (customElements.get("kind-surface")) return;
  defineMarkdown();
  defineTypingIndicator();
  defineBasicBlocks();
  createParts(surfacePrimitive, {
    root: {
      tag: "kind-surface",
      display: "block",
      events: { onAction: "surfaceaction", onError: "surfaceerror" },
      defaults: { agentConfirm: true },
      render: (el, instance) => {
        const host = el as KindSurfaceElement;
        let drawing = drawings.get(el);
        // An element put back in the page gets a new instance, whose controllers the blocks must hold.
        if (drawing?.instance !== instance) {
          drawing?.clear();
          drawing = createDrawing(host, el, instance as unknown as Instance);
          drawings.set(el, drawing);
        }
        drawing.draw();
        return (instance as unknown as Instance).subscribe(drawing.draw);
      },
    },
    pending: block("kind-surface-pending"),
    text: block("kind-surface-text"),
    image: wraps("kind-surface-image", "img"),
    icon: { tag: "kind-surface-icon" },
    video: wraps("kind-surface-video", "video"),
    "audio-player": wraps("kind-surface-audio-player", "audio"),
    row: block("kind-surface-row"),
    column: block("kind-surface-column"),
    list: block("kind-surface-list"),
    "list-item": block("kind-surface-list-item"),
    card: block("kind-surface-card"),
    tabs: block("kind-surface-tabs"),
    modal: block("kind-surface-modal"),
    divider: block("kind-surface-divider"),
    button: { tag: "kind-surface-button", target: wrappedButton, display: "contents" },
    "text-field": block("kind-surface-text-field"),
    "check-box": block("kind-surface-check-box"),
    "choice-picker": block("kind-surface-choice-picker"),
    slider: block("kind-surface-slider"),
    "date-time-input": block("kind-surface-date-time-input"),
    block: block("kind-surface-block"),
    error: block("kind-surface-error"),
  });
}

export type KindSurfaceEvents = {
  surfaceaction: CustomEvent<
    { value: SurfaceAction } & Pick<ActionDetails, "source"> & Pick<UiActionDetail, "waitUntil">
  >;
  surfaceerror: CustomEvent<{ value: Parameters<NonNullable<SurfaceOptions["onError"]>>[0] }>;
};

export interface KindSurfaceElement
  extends UiElement<KindSurfaceEvents>,
    AttributeProperties<
      typeof surfacePrimitive,
      "data" | "catalogs" | "readers" | "urlPolicy" | "openUrl" | "onAction" | "onError"
    > {
  data?: SurfaceOptions["data"];
  catalogs?: SurfaceOptions["catalogs"];
  readers?: SurfaceOptions["readers"];
  urlPolicy?: SurfaceOptions["urlPolicy"];
  openUrl?: SurfaceOptions["openUrl"];
  /**
   * The blocks to draw, by component type, read as each node is first drawn.
   * @default basicBlocks
   */
  blocks?: SurfaceBlocks;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-surface": KindSurfaceElement;
    "kind-surface-audio-player": HTMLElement;
    "kind-surface-block": HTMLElement;
    "kind-surface-button": HTMLElement;
    "kind-surface-card": HTMLElement;
    "kind-surface-check-box": HTMLElement;
    "kind-surface-choice-picker": HTMLElement;
    "kind-surface-column": HTMLElement;
    "kind-surface-date-time-input": HTMLElement;
    "kind-surface-divider": HTMLElement;
    "kind-surface-error": HTMLElement;
    "kind-surface-icon": HTMLElement;
    "kind-surface-image": HTMLElement;
    "kind-surface-list": HTMLElement;
    "kind-surface-list-item": HTMLElement;
    "kind-surface-modal": HTMLElement;
    "kind-surface-pending": HTMLElement;
    "kind-surface-row": HTMLElement;
    "kind-surface-slider": HTMLElement;
    "kind-surface-tabs": HTMLElement;
    "kind-surface-text": HTMLElement;
    "kind-surface-text-field": HTMLElement;
    "kind-surface-video": HTMLElement;
  }
}
