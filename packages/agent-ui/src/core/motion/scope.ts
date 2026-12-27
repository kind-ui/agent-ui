import type { MotionMode } from "./presets.js";

/**
 * Sets `motion` for the work rows (Step and every Step-based component) and Conversations inside an element that
 * don't set their own; other components read only their own `motion`. Conversation and Step-based components write it on their root when their
 * own `motion` is set, so the rows inside them follow it.
 */
export const MOTION_SCOPE = "data-kind-motion";

const MODES: readonly string[] = ["auto", "reduced", "none"] satisfies MotionMode[];

const hostOf = (root: Node): Element | undefined => (root as Partial<ShadowRoot>).host;

/** The motion the nearest element around `el`, not `el` itself, sets through `data-kind-motion`, across shadow roots. */
export const scopedMotion = (el: Element): MotionMode | undefined => {
  for (let at = el.parentElement ?? hostOf(el.getRootNode()); at; at = hostOf(at.getRootNode())) {
    const value = at.closest(`[${MOTION_SCOPE}]`)?.getAttribute(MOTION_SCOPE);
    if (value) return MODES.includes(value) ? (value as MotionMode) : undefined;
  }
  return undefined;
};

// One observer per document or shadow root, which hears only the scope attribute, so a row costs nothing until a
// scope changes.
const watched = new Map<Node, { observer: MutationObserver; listeners: Set<() => void> }>();

const rootsAround = (el: Element) => {
  const roots = [el.getRootNode()];
  for (let host = hostOf(roots[0] as Node); host; host = hostOf(roots.at(-1) as Node))
    roots.push(host.getRootNode());
  return roots;
};

const watch = (el: Element, listener: () => void): (() => void) => {
  if (typeof MutationObserver !== "function") return () => {};
  const roots = rootsAround(el);
  for (const root of roots) {
    let entry = watched.get(root);
    if (!entry) {
      const listeners = new Set<() => void>();
      const observer = new MutationObserver(() => {
        for (const changed of [...listeners]) changed();
      });
      observer.observe(root, { attributes: true, attributeFilter: [MOTION_SCOPE], subtree: true });
      entry = { observer, listeners };
      watched.set(root, entry);
    }
    entry.listeners.add(listener);
  }
  return () => {
    for (const root of roots) {
      const entry = watched.get(root);
      if (!entry) continue;
      entry.listeners.delete(listener);
      if (entry.listeners.size) continue;
      entry.observer.disconnect();
      watched.delete(root);
    }
  };
};

type MotionStore = { get(): { motion: MotionMode }; set(next: { motion: MotionMode }): void };

/**
 * Keeps `store`'s `motion` at the component's own `motion` option, else the nearest scope's, else `"auto"`. `bind`
 * takes the component's root and follows scope changes until its cleanup; call `resolve` when the options change.
 */
export const inheritMotion = (store: MotionStore, options: () => { motion?: MotionMode | undefined }) => {
  let root: Element | undefined;
  const resolve = (current = options()) => {
    const motion = current.motion ?? (root && scopedMotion(root)) ?? "auto";
    if (store.get().motion !== motion) store.set({ motion });
  };
  return {
    resolve,
    bind: (el: Element) => {
      root = el;
      resolve();
      const stop = watch(el, () => resolve());
      return () => {
        stop();
        root = undefined;
      };
    },
  };
};
