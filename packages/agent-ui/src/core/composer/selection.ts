import type { TextRange } from "@ui-sdk/core/token-input";

const token = '[data-slot="token-input-host"]';
const textLength = (text: string) => text.replaceAll("\u200b", "").length;
const size = (node: Node): number => {
  if (node instanceof Text) return textLength(node.data);
  if (node instanceof Element) {
    if (node.matches(token)) return 1;
    if (node.hasAttribute("data-ui-sentinel")) return 0;
    if (node.localName === "br") return 1;
  }
  return Array.from(node.childNodes).reduce((total, child) => total + size(child), 0);
};

export function tokenSelection(editor: HTMLElement): TextRange | null {
  const selection = editor.ownerDocument.getSelection();
  if (selection?.rangeCount !== 1) return null;
  const root = editor.getRootNode();
  const [range] =
    root instanceof ShadowRoot && "getComposedRanges" in selection
      ? selection.getComposedRanges({ shadowRoots: [root] })
      : [selection.getRangeAt(0)];
  if (!range) return null;
  const { startContainer, startOffset, endContainer, endOffset } = range;
  if (!editor.contains(startContainer) || !editor.contains(endContainer)) return null;
  const offsetOf = (node: Node, offset: number) => {
    const host = (node instanceof Element ? node : node.parentElement)?.closest(token);
    const point = host && editor.contains(host) ? host : node;
    let total =
      point === host
        ? Number(node === host && offset > 0)
        : node instanceof Text
          ? textLength(node.data.slice(0, offset))
          : Array.from(node.childNodes)
              .slice(0, offset)
              .reduce((sum, child) => sum + size(child), 0);
    for (let current = point; current !== editor && current.parentNode; current = current.parentNode) {
      for (let sibling = current.previousSibling; sibling; sibling = sibling.previousSibling)
        total += size(sibling);
    }
    return total;
  };
  return { start: offsetOf(startContainer, startOffset), end: offsetOf(endContainer, endOffset) };
}
