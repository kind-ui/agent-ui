import { type Fact, type FactsState, factsPrimitive } from "@kind-ui/agent-ui/experimental/genui/facts";
import { createParts } from "@ui-sdk/web";
import type { AttributeProperties, UiElement } from "@ui-sdk/web/events";

// The rows drawn into each list, by index, as React keys the items: a fact that changes is drawn again in place.
// Kept across `render` calls and instances, which UI SDK makes again as options change and the element moves.
const rows = new WeakMap<HTMLDListElement, { fact: Fact; item: HTMLElement }[]>();

const ownList = (el: HTMLElement): HTMLDListElement =>
  el.querySelector<HTMLDListElement>(":scope > dl") ?? el.appendChild(el.ownerDocument.createElement("dl"));

const element = (document: Document, tag: string, slot: string, text: string) => {
  const part = document.createElement(tag);
  part.setAttribute("data-slot", slot);
  part.textContent = text;
  return part;
};

// A `dl` may hold only `dt`, `dd` and `div` groups of them, so the facts are native elements in React's markup, not
// custom element parts.
const drawItem = (document: Document, { label, value, hint }: Fact) => {
  const item = document.createElement("div");
  item.setAttribute("data-slot", "kind-facts-item");
  item.append(
    element(document, "dt", "kind-facts-label", label),
    element(document, "dd", "kind-facts-value", value),
  );
  if (hint) item.append(element(document, "dd", "kind-facts-hint", hint));
  return item;
};

/**
 * `<kind-facts>` renders a `dl` of its `items`, set as a property: each a `div` holding the fact's label as a `dt`, its
 * value as a `dd`, and its hint as a second `dd`. A `dl` written inside it is drawn again from `items`.
 */
export function defineFacts(): void {
  if (customElements.get("kind-facts")) return;
  createParts(factsPrimitive, {
    root: {
      tag: "kind-facts",
      target: ownList,
      display: "contents",
      render: (el, instance) => {
        const draw = () => {
          const list = ownList(el);
          const kept = rows.get(list);
          // A list this element didn't draw, or one whose rows someone moved or removed, is drawn again whole.
          const drawn = kept?.every(({ item }) => item.parentNode === list) ? kept : [];
          if (drawn !== kept) {
            rows.set(list, drawn);
            list.replaceChildren();
          }
          const { items } = instance.get() as FactsState;
          items.forEach((fact, index) => {
            const previous = drawn[index];
            if (previous?.fact === fact) return;
            const item = drawItem(el.ownerDocument, fact);
            if (previous) previous.item.replaceWith(item);
            else list.append(item);
            drawn[index] = { fact, item };
          });
          for (const { item } of drawn.splice(items.length)) item.remove();
        };
        draw();
        return instance.subscribe(draw);
      },
    },
  });
}

export interface KindFactsElement
  extends UiElement<Record<never, never>>,
    AttributeProperties<typeof factsPrimitive, "items"> {
  items?: Fact[];
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-facts": KindFactsElement;
  }
}
