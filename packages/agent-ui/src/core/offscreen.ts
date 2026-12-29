/** Marks an element `data-kind-offscreen` while it's out of view, which pauses the loops inside it. */
export const OFFSCREEN = "data-kind-offscreen";

let observer: IntersectionObserver | undefined;
const counts = new WeakMap<Element, number>();

// Pauses or plays the endless script-driven animations inside; CSS pauses its own loops from the attribute.
function mark(el: Element, offscreen: boolean): void {
  if (el.hasAttribute(OFFSCREEN) === offscreen) return;
  el.toggleAttribute(OFFSCREEN, offscreen);
  for (const animation of el.getAnimations?.({ subtree: true }) ?? []) {
    if (typeof CSSAnimation !== "undefined" && animation instanceof CSSAnimation) continue;
    if (animation.effect?.getTiming().iterations !== Number.POSITIVE_INFINITY) continue;
    if (offscreen) animation.pause();
    else if (animation.playState === "paused") animation.play();
  }
}

/**
 * Watches `el` with one shared `IntersectionObserver` and marks it `data-kind-offscreen` while it's out of view, so
 * spinners and dots inside stop drawing frames nobody sees. Returns the cleanup.
 */
export function pauseOffscreen(el: Element): () => void {
  if (typeof IntersectionObserver === "undefined") return () => {};
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) mark(entry.target, !entry.isIntersecting);
    },
    { rootMargin: "64px" },
  );
  counts.set(el, (counts.get(el) ?? 0) + 1);
  observer.observe(el);
  return () => {
    const count = (counts.get(el) ?? 1) - 1;
    if (count > 0) {
      counts.set(el, count);
      return;
    }
    counts.delete(el);
    observer?.unobserve(el);
    mark(el, false);
  };
}
