import { matchRanges } from "@ui-sdk/core/text-match";
import { createMarkdownEngine, type MarkdownEngine, type MdNode } from "../markdown/index.js";

/** A match: the message at `index` in the searched list, from `start` to `end` of its `searchText`, like `slice`. */
export type ConversationSearchMatch = { index: number; start: number; end: number };

// Blocks, list items, table cells and line breaks read as separate lines, so a search never matches across them.
const BREAK = "\n";

const BLOCKS = new Set([
  "paragraph",
  "heading",
  "blockquote",
  "details",
  "code",
  "list",
  "listItem",
  "table",
  "tableRow",
  "tableCell",
  "thematicBreak",
]);

function textOf(node: MdNode): string {
  switch (node.type) {
    case "text":
    case "inlineCode":
    case "code":
      return node.value;
    // An image with a safe URL renders an `img`, whose alt is no text node; one without renders its alt as text.
    case "image":
      return node.url === null ? node.alt : "";
    case "break":
      return BREAK;
    case "thematicBreak":
    // A formula renders typeset markup, not its TeX.
    case "math":
      return "";
    case "details":
      return [node.summary.map(textOf).join(""), ...node.blocks.map((block) => textOf(block.node))].join(
        BREAK,
      );
    default:
      return node.children
        .map(textOf)
        .join(node.children.some((child) => BLOCKS.has(child.type)) ? BREAK : "");
  }
}

/**
 * The text Markdown renders, as the Markdown view lays it out: text and inline code as they read, a line break
 * between blocks, list items and table cells, an image's alt left out (it renders no text), and a code block's code
 * without its header. Pass the `engine` that read the message's earlier text, so a streamed message parses only the
 * blocks that changed.
 */
export function searchText(markdown: string, engine: MarkdownEngine = createMarkdownEngine()): string {
  return blockTexts(markdown, engine).join(BREAK);
}

const blockTexts = (markdown: string, engine: MarkdownEngine) =>
  engine.set(markdown, false).map((block) => textOf(block.node));

/** `searchText`, and where each block starts in it. */
export function searchBlocks(markdown: string, engine: MarkdownEngine): { text: string; blocks: number[] } {
  const blocks: number[] = [];
  let text = "";
  for (const [index, block] of blockTexts(markdown, engine).entries()) {
    if (index > 0) text += BREAK;
    blocks.push(text.length);
    text += block;
  }
  return { text, blocks };
}

const NEXT_MATCH_WITHIN = 64;

/** Whether `index` falls inside a surrogate pair, whose halves don't fold on their own. */
const splitsPair = (text: string, index: number): boolean =>
  (text.codePointAt(index - 1) ?? 0) > 0xffff;

/** Every place `query` appears in `text`, in order, with case and accents folded as UI SDK's `matchRanges` folds them. */
export function rangesOf(text: string, query: string): { start: number; end: number }[] {
  const ranges: { start: number; end: number }[] = [];
  const { length } = query.trim();
  if (!length) return ranges;
  // `matchRanges` folds all it's given and stops at the first match, so after one only a short slice
  // is searched, doubling until the next.
  let size = text.length;
  for (let from = 0; from < text.length; ) {
    let end = from + size;
    if (splitsPair(text, end)) end += 1;
    const [range] = matchRanges(text.slice(from, end), query, "contains");
    if (range) {
      ranges.push({ start: from + range.start, end: from + range.end });
      from += range.end;
      size = length + NEXT_MATCH_WITHIN;
    } else if (end >= text.length) {
      break;
    } else {
      // A match can start in this slice and end in the next.
      from = end - length + 1;
      if (splitsPair(text, from)) from -= 1;
      size *= 2;
    }
  }
  return ranges;
}

/** Every match of `query` in each text, in order. A blank query matches nothing. */
export function findMatches(texts: readonly string[], query: string): ConversationSearchMatch[] {
  return texts.flatMap((text, index) => rangesOf(text, query).map((range) => ({ index, ...range })));
}
