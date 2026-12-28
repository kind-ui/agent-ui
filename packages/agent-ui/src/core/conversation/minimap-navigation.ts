import type { createRovingFocus, definePrimitive } from "@ui-sdk/core";
import type { TurnPreview } from "./follow-minimap.js";
import { createTurnPreviewCard } from "./turn-preview.js";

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
  const card = createTurnPreviewCard(track);

  const close = () => card.close();
  const show = (mark: Mark) => {
    card.show(mark.button, previewOf(mark.index));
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
    if (card.contains(next) || (next instanceof Node && card.anchor?.contains(next))) return;
    if (event.type === "focusout") close();
    else card.leave();
  };
  track.addEventListener(
    "pointerover",
    (event) => {
      if (event.pointerType === "touch" || event.buttons) return;
      const mark = event.target && byButton.get(event.target);
      if (mark) show(mark);
      else if (card.contains(event.target)) {
        const held = card.anchor && byButton.get(card.anchor);
        if (held) show(held);
      }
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
    isPreview: (target: EventTarget | null) => card.contains(target),
    refreshPreview() {
      const mark = card.anchor && byButton.get(card.anchor);
      if (mark) card.refresh(previewOf(mark.index));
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
        if (card.anchor === mark.button) close();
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
