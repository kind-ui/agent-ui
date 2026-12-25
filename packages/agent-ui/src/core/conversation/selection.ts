type Boundary = { index: number; offset: number };

// Characters from the start of `row` to the boundary.
const offsetIn = (row: HTMLElement, node: Node, offset: number) => {
  const range = row.ownerDocument.createRange();
  range.setStart(row, 0);
  range.setEnd(node, offset);
  return range.toString().length;
};

// The text node and offset `offset` characters into `row`, clamped to its end. A start at the edge between two text
// nodes goes to the next one, or the selection would begin in the block before and take its line break.
const pointIn = (row: HTMLElement, offset: number, start = false): [Node, number] => {
  const walker = row.ownerDocument.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  let last: Text | undefined;
  let left = offset;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (left < node.length || (left === node.length && !start)) return [node, left];
    left -= node.length;
    last = node;
  }
  return last ? [last, last.length] : [row, row.childNodes.length];
};

export function bindConversationSelection(
  viewport: HTMLElement,
  rows: ReadonlyMap<number, HTMLElement>,
  change: (start?: number, end?: number) => void,
): () => void {
  const doc = viewport.ownerDocument;
  const shadow = viewport.getRootNode();
  // A selection collapses without a press or a key when a row it ends in draws again, like a streaming answer's
  // Markdown. That isn't the reader clearing it, so it comes back at the same characters. Chromium collapses it
  // without a `selectionchange`, so the viewport's mutations are watched too, while there's a selection to keep.
  let acted = false;
  let saved: { start: Boundary; end: Boundary } | undefined;
  const act = (event: Event) => {
    // Copying or finding doesn't move a selection.
    if (event instanceof KeyboardEvent && (event.ctrlKey || event.metaKey)) return;
    acted = true;
  };
  const boundary = (node: Node, offset: number): Boundary | undefined => {
    for (const [index, row] of rows)
      if (row.contains(node)) return { index, offset: offsetIn(row, node, offset) };
    return undefined;
  };
  const restore = (selection: Selection) => {
    const startRow = saved && rows.get(saved.start.index);
    const endRow = saved && rows.get(saved.end.index);
    if (!saved || !startRow?.isConnected || !endRow?.isConnected) return;
    const range = doc.createRange();
    range.setStart(...pointIn(startRow, saved.start.offset, true));
    range.setEnd(...pointIn(endRow, saved.end.offset));
    selection.removeAllRanges();
    selection.addRange(range);
  };
  const redrawn = () => {
    const selection = doc.getSelection();
    if (!acted && selection?.rangeCount === 1 && selection.isCollapsed) restore(selection);
  };
  const mutations = typeof MutationObserver === "function" ? new MutationObserver(redrawn) : undefined;
  const keep = (next: typeof saved) => {
    if (!saved && next) mutations?.observe(viewport, { childList: true, subtree: true });
    else if (saved && !next) mutations?.disconnect();
    saved = next;
  };
  const update = () => {
    const selection = doc.getSelection();
    if (selection?.rangeCount !== 1) {
      keep(undefined);
      change();
      return;
    }
    if (selection.isCollapsed) {
      if (!acted && saved) return restore(selection);
      keep(undefined);
      change();
      return;
    }
    const [selected] =
      shadow instanceof ShadowRoot && "getComposedRanges" in selection
        ? selection.getComposedRanges({ shadowRoots: [shadow] })
        : [selection.getRangeAt(0)];
    if (!selected) {
      keep(undefined);
      change();
      return;
    }
    acted = false;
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
    const start = boundary(range.startContainer, range.startOffset);
    const end = boundary(range.endContainer, range.endOffset);
    keep(start && end ? { start, end } : undefined);
    change(first, last);
  };
  doc.addEventListener("selectionchange", update);
  doc.addEventListener("pointerdown", act, true);
  doc.addEventListener("keydown", act, true);
  return () => {
    mutations?.disconnect();
    doc.removeEventListener("selectionchange", update);
    doc.removeEventListener("pointerdown", act, true);
    doc.removeEventListener("keydown", act, true);
  };
}
