// Where focus or a paste already has somewhere to go: a field, or a dialog or menu the person is in.
const ELSEWHERE =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

// The nearest ancestor matching `selector`, crossing out of shadow roots.
function closestAcross(el: Element, selector: string): Element | null {
  for (let at: Element | null = el; at; ) {
    const found = at.closest(selector);
    if (found) return found;
    const root = at.getRootNode();
    at = root instanceof ShadowRoot ? root.host : null;
  }
  return null;
}

/** Whether `target` is in a field, dialog or menu outside `root`, which keeps focus or a paste of its own. */
export const isElsewhere = (target: EventTarget | null, root: Element): boolean =>
  target instanceof Element && !root.contains(target) && closestAcross(target, ELSEWHERE) !== null;

/** The focused element, inside any shadow roots, rather than the host a shadow root's focus reads as. */
export function focusedIn(doc: Document): Element | null {
  let focused = doc.activeElement;
  while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
  return focused;
}

/** Calls `onPaste` for a paste on `root`'s page that lands in no field, dialog or menu. Returns a cleanup. */
export function listenForPagePaste(root: Element, onPaste: (event: ClipboardEvent) => void): () => void {
  const doc = root.ownerDocument;
  const listener = (event: ClipboardEvent) => {
    const target = event.composedPath()[0] ?? null;
    if (!event.defaultPrevented && !root.contains(target as Node) && !isElsewhere(target, root))
      onPaste(event);
  };
  doc.addEventListener("paste", listener);
  return () => doc.removeEventListener("paste", listener);
}
