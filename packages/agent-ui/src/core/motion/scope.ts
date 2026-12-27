import type { MotionMode } from "./presets.js";

/**
 * Sets `motion` for every component inside an element that doesn't set its own: work rows (Step and every
 * Step-based component) and Conversation. Conversation and Step-based components write it on their root when their
 * own `motion` is set, so the rows inside them follow it.
 */
export const MOTION_SCOPE = "data-kind-motion";

const MODES: readonly string[] = ["auto", "reduced", "none"] satisfies MotionMode[];

/** The motion the nearest element around `el`, not `el` itself, sets through `data-kind-motion`. */
export const scopedMotion = (el: Element): MotionMode | undefined => {
  const value = el.parentElement?.closest(`[${MOTION_SCOPE}]`)?.getAttribute(MOTION_SCOPE);
  return value && MODES.includes(value) ? (value as MotionMode) : undefined;
};

// One observer for the page, which hears only the scope attribute, so a row costs nothing until a scope changes.
const listeners = new Set<() => void>();
let observer: MutationObserver | undefined;

const watch = (el: Element, listener: () => void): (() => void) => {
  listeners.add(listener);
  if (!observer && typeof MutationObserver === "function") {
    observer = new MutationObserver(() => {
      for (const changed of [...listeners]) changed();
    });
    observer.observe(el.ownerDocument.documentElement, {
      attributes: true,
      attributeFilter: [MOTION_SCOPE],
      subtree: true,
    });
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    observer?.disconnect();
    observer = undefined;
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
