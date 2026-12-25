import { type KbdState, kbdPrimitive } from "@kind-ui/agent-ui/core";
import { createParts, wrappedChild } from "@ui-sdk/web";
import type { AttributeProperties, UiElement } from "@ui-sdk/web/events";

// The `kbd`s this element filled in. One someone wrote text into keeps it, as React's `Kbd` children do. Kept across
// instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();

/** `<kind-kbd keys="mod+k">` writes the keys, as this platform shows them, into an empty `kbd` it holds. */
export function defineKbd(): void {
  if (customElements.get("kind-kbd")) return;
  createParts(kbdPrimitive, {
    root: {
      tag: "kind-kbd",
      target: wrappedChild("kbd"),
      display: "contents",
      render: (el, instance) => {
        if (!el.firstElementChild && !el.textContent?.trim())
          el.append(el.ownerDocument.createElement("kbd"));
        const draw = () => {
          const kbd = el.querySelector(":scope > kbd");
          if (!kbd || (!owned.has(kbd) && kbd.textContent?.trim())) return;
          owned.add(kbd);
          const { text } = instance.get() as KbdState;
          if (kbd.textContent !== text) kbd.textContent = text;
        };
        draw();
        return instance.subscribe(draw);
      },
    },
  });
}

export interface KindKbdElement
  extends UiElement<Record<never, never>>,
    AttributeProperties<typeof kbdPrimitive> {}

declare global {
  interface HTMLElementTagNameMap {
    "kind-kbd": KindKbdElement;
  }
}
