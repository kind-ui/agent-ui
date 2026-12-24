export function bindConversationSelection(
  viewport: HTMLElement,
  rows: ReadonlyMap<number, HTMLElement>,
  change: (start?: number, end?: number) => void,
): () => void {
  const doc = viewport.ownerDocument;
  const shadow = viewport.getRootNode();
  const update = () => {
    const selection = doc.getSelection();
    if (selection?.rangeCount !== 1 || selection.isCollapsed) {
      change();
      return;
    }
    const [selected] =
      shadow instanceof ShadowRoot && "getComposedRanges" in selection
        ? selection.getComposedRanges({ shadowRoots: [shadow] })
        : [selection.getRangeAt(0)];
    if (!selected) {
      change();
      return;
    }
    const range = doc.createRange();
    range.setStart(selected.startContainer, selected.startOffset);
    range.setEnd(selected.endContainer, selected.endOffset);
    let first: number | undefined;
    let last: number | undefined;
    for (const [index, row] of rows) {
      if (!range.intersectsNode(row)) continue;
      first = Math.min(index, first ?? index);
      last = Math.max(index, last ?? index);
    }
    change(first, last);
  };
  doc.addEventListener("selectionchange", update);
  return () => doc.removeEventListener("selectionchange", update);
}
