import { bindLayer, type createRovingFocus, type definePrimitive, position } from "@ui-sdk/core";
import type { TurnPreview } from "./follow-minimap.js";

type Mark = {
  key: string;
  index: number;
  button: HTMLButtonElement;
  unbind?: () => void;
};

/** UI SDK helpers the caller already loaded, handed over so this deferred chunk doesn't import them again. */
export type FocusKit = {
  definePrimitive: typeof definePrimitive;
  createRovingFocus: typeof createRovingFocus;
};

const defineFocus = (kit: FocusKit) =>
  kit.definePrimitive({
    name: "kind-minimap-focus",
    state: () => ({ focused: null as string | null }),
    api: (context) => ({
      roving: kit.createRovingFocus(context, { slot: "mark", key: "focused" }),
    }),
    slots: () => ({}),
  });
let focusPrimitive: ReturnType<typeof defineFocus> | undefined;
let nextId = 0;

export function bindTurnNavigation(
  track: HTMLElement & { moveBefore?: (node: Node, before: Node | null) => void },
  previewOf: (index: number) => TurnPreview | null | undefined,
  jump: (index: number) => void,
  kit: FocusKit,
) {
  const { ownerDocument: doc } = track;
  focusPrimitive ??= defineFocus(kit);
  const focus = focusPrimitive({ id: `kind-minimap-${++nextId}` });
  const { roving } = focus.api;
  const marks = new Map<string, Mark>();
  const byButton = new Map<EventTarget, Mark>();
  const listeners = new AbortController();
  const { signal } = listeners;
  let card: HTMLDivElement | undefined;
  let title: HTMLElement;
  let excerpt: HTMLSpanElement;
  let anchor: Mark | undefined;
  let dispose: (() => void) | undefined;
  let hide: ReturnType<typeof setTimeout> | undefined;

  const close = () => {
    clearTimeout(hide);
    dispose?.();
    dispose = undefined;
    anchor?.button.removeAttribute("aria-describedby");
    anchor = undefined;
    card?.remove();
    card = undefined;
  };
  const show = (mark: Mark) => {
    clearTimeout(hide);
    if (anchor === mark) return;
    close();
    const preview = previewOf(mark.index);
    if (!preview?.title && !preview?.excerpt) return;
    anchor = mark;
    card = doc.createElement("div");
    card.id = `${focus.id}-preview`;
    card.setAttribute("role", "tooltip");
    card.dataset.minimapPreview = "";
    title = doc.createElement("strong");
    excerpt = doc.createElement("span");
    card.append(title, excerpt);
    writePreview(card, mark, preview);
    track.append(card);
    const unlayer = bindLayer(card, {
      topLayer: true,
      contains: (target) => mark.button.contains(target),
      onDismiss: close,
    });
    const unposition = position(mark.button, card, { side: "inline-start", sideOffset: 4 });
    dispose = () => {
      unposition();
      unlayer();
    };
  };
  const writePreview = (card: HTMLElement, mark: Mark, preview: TurnPreview) => {
    const text = preview.excerpt ?? "";
    if (title.textContent !== preview.title) title.textContent = preview.title;
    if (excerpt.textContent !== text) excerpt.textContent = text;
    const description = text ? card.id : null;
    if (mark.button.getAttribute("aria-describedby") !== description) {
      if (description) mark.button.setAttribute("aria-describedby", description);
      else mark.button.removeAttribute("aria-describedby");
    }
  };
  const syncFocus = () => {
    for (const mark of marks.values()) {
      const tabindex = roving.tabIndex(focus.get(), { key: mark.key, props: {} });
      if (mark.button.getAttribute("tabindex") !== tabindex) mark.button.setAttribute("tabindex", tabindex);
    }
  };
  const unsubscribe = focus.subscribe(syncFocus);
  const leave = (event: FocusEvent | PointerEvent) => {
    const next = event.relatedTarget;
    if (next instanceof Node && (card?.contains(next) || anchor?.button.contains(next))) return;
    clearTimeout(hide);
    if (event.type === "focusout") close();
    else
      hide = setTimeout(() => {
        if (!anchor?.button.matches(":focus-visible")) close();
      }, 100);
  };
  track.addEventListener(
    "pointerover",
    (event) => {
      if (event.pointerType === "touch" || event.buttons) return;
      const mark = event.target && byButton.get(event.target);
      if (mark) show(mark);
      else if (event.target instanceof Node && card?.contains(event.target)) clearTimeout(hide);
    },
    { signal },
  );
  track.addEventListener("pointerout", leave, { signal });
  track.addEventListener(
    "focusin",
    (event) => {
      const mark = event.target && byButton.get(event.target);
      if (mark) show(mark);
    },
    { signal },
  );
  track.addEventListener("focusout", leave, { signal });
  track.addEventListener(
    "keydown",
    (event) => {
      const mark = event.target && byButton.get(event.target);
      if (mark) roving.keydown(event, mark.button);
    },
    { signal },
  );
  track.addEventListener(
    "click",
    (event) => {
      const mark = event.target && byButton.get(event.target);
      if (mark) {
        jump(mark.index);
        close();
      }
    },
    { signal },
  );

  return {
    isMark: (target: EventTarget | null) => target !== null && byButton.has(target),
    isPreview: (target: EventTarget | null) => target instanceof Node && card?.contains(target),
    refreshPreview() {
      if (!card || !anchor) return;
      const preview = previewOf(anchor.index);
      if (preview?.title || preview?.excerpt) writePreview(card, anchor, preview);
      else close();
    },
    update(
      turns: readonly number[],
      keyOf: (index: number) => string,
      at: (index: number) => number,
      names: boolean,
    ) {
      const keys = turns.map(keyOf);
      const kept = new Set(keys);
      let recover: number | undefined;
      for (const [key, mark] of marks) {
        if (kept.has(key)) continue;
        if (anchor === mark) close();
        if (mark.button.matches(":focus")) recover = mark.index;
        mark.unbind?.();
        mark.button.remove();
        byButton.delete(mark.button);
        marks.delete(key);
      }
      let previous: HTMLButtonElement | undefined;
      turns.forEach((index, ordinal) => {
        const key = keys[ordinal] ?? String(index);
        let mark = marks.get(key);
        const label = names || !mark ? previewOf(index)?.title?.trim() || `turn ${ordinal + 1}` : undefined;
        if (!mark) {
          const button = doc.createElement("button");
          button.type = "button";
          button.dataset.minimapMark = "";
          mark = { key, index, button };
          marks.set(key, mark);
          byButton.set(button, mark);
        }
        mark.index = index;
        const { button } = mark;
        const next = previous ? previous.nextSibling : track.firstChild;
        if (button !== next) {
          if (button.isConnected && track.moveBefore) track.moveBefore(button, next);
          else {
            const focused = button.matches(":focus");
            track.insertBefore(button, next);
            if (focused) roving.focus(key);
          }
        }
        mark.unbind ??= roving.bind(button, { key, props: {} });
        if (label && button.getAttribute("aria-label") !== `Jump to ${label}`)
          button.setAttribute("aria-label", `Jump to ${label}`);
        const top = `${at(index) * 100}%`;
        if (button.style.getPropertyValue("--kind-minimap-mark") !== top)
          button.style.setProperty("--kind-minimap-mark", top);
        previous = button;
      });
      syncFocus();
      if (recover !== undefined) {
        const next = turns.findIndex((index) => index >= recover);
        roving.focus(keys[next < 0 ? keys.length - 1 : next]);
      }
    },
    close,
    destroy() {
      close();
      listeners.abort();
      unsubscribe();
      for (const { button, unbind } of marks.values()) {
        unbind?.();
        button.remove();
      }
      focus.destroy();
    },
  };
}
