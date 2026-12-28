import type { TokenizerExtension } from "marked";
import type { Root } from "mdast";
import {
  type Extension as FromMarkdownExtension,
  fromMarkdown,
  type Options,
} from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import remend from "remend";
import type { Diagram } from "../code-block/code-block.js";
import type { Typeset } from "../markdown-math/markdown-math.js";
import { type MarkdownBlock, nest, openDetails, type Piece, toFlow } from "./ast.js";
import { extend, type Parsed, tailOf } from "./extend.js";
import { countFinalBlocks, type Split, splitBlocks } from "./split.js";

/** Adds syntax to the engine and renders it, like `math()` and `mermaid()` from `@kind-ui/agent-ui/markdown/*`. */
export interface MarkdownExtension {
  /** Reads a block that may hold blank lines whole, so streaming splits it as one. */
  block?: TokenizerExtension;
  micromark?: NonNullable<Options["extensions"]>[number];
  fromMarkdown?: FromMarkdownExtension;
  /** Typesets `math` nodes. */
  typeset?: Typeset;
  /** Draws fenced code in these languages as a diagram, once its fence closes. */
  diagrams?: Record<string, Diagram>;
}

export interface MarkdownEngine {
  set(source: string, streaming: boolean): MarkdownBlock[];
  /** Blocks parsed, and the characters read to parse them. */
  stats(): { parses: number; characters: number };
}

function fnv1a32hex(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function createMarkdownEngine({
  extensions = [],
}: {
  extensions?: MarkdownExtension[];
} = {}): MarkdownEngine {
  const blockExtensions = extensions.flatMap((extension) => (extension.block ? [extension.block] : []));
  const parse = {
    extensions: [
      gfm(),
      ...extensions.flatMap((extension) => (extension.micromark ? [extension.micromark] : [])),
    ],
    mdastExtensions: [
      gfmFromMarkdown(),
      ...extensions.flatMap((extension) => (extension.fromMarkdown ? [extension.fromMarkdown] : [])),
    ],
  };
  let parses = 0;
  let characters = 0;
  const parseBlock = (text: string): Parsed => {
    let tree: Root | undefined;
    const flow = toFlow(text, (part) => {
      characters += part.length;
      const read = fromMarkdown(part, parse);
      // The first is the whole block; the rest are the insides of its `<details>`.
      tree ??= read;
      return read;
    });
    return { flow, tail: tree && tailOf(text, tree) };
  };
  let split: Split | undefined;
  let pieces: (Piece & Parsed & { source: string; text: string })[] = [];
  let blocks: MarkdownBlock[] = [];
  // The pieces each block was made from: one, or those a `<details>` runs through.
  let made: (typeof pieces)[] = [];

  return {
    set(source, streaming) {
      split = splitBlocks(source, split, blockExtensions);
      const { blocks: sources } = split;
      const finalCount = streaming ? countFinalBlocks(sources) : sources.length;
      pieces = sources.map((block, index) => {
        const final = index < finalCount;
        const previous = pieces[index];
        if (final && previous?.final && previous.source === block) return previous;
        // Trailing blank lines don't change a block's tree, so a block that just ended is not parsed again.
        const trimmed = block.replace(/\n+$/, "");
        // remend never touches final blocks (spec §6).
        const text =
          streaming && index === sources.length - 1
            ? remend(trimmed, { katex: false, linkMode: "text-only" })
            : trimmed;
        if (previous?.text === text) {
          return previous.source === block && previous.final === final
            ? previous
            : { ...previous, source: block, final };
        }
        parses += 1;
        const parsed = (previous && extend(previous, text, parseBlock)) ?? parseBlock(text);
        return { source: block, text, ...parsed, final, hash: fnv1a32hex(text) };
      });

      const next: MarkdownBlock[] = [];
      const nextMade: typeof made = [];
      for (let start = 0; start < pieces.length; ) {
        const index = next.length;
        const previous = blocks[index];
        const last = made[index];
        const first = start;
        let open = 0;
        do {
          open = openDetails(pieces[start]?.flow ?? [], open);
          start += 1;
        } while (open > 0 && start < pieces.length);
        const own = pieces.slice(first, start);
        nextMade.push(own);
        const final = start <= finalCount && (open === 0 || !streaming);
        const unchanged = last?.length === own.length;
        if (previous?.final === final && unchanged && last.every((piece, at) => piece === own[at])) {
          next.push(previous);
          continue;
        }
        // A block whose text didn't change keeps its tree.
        const node =
          previous && unchanged && last[0]?.flow === own[0]?.flow && own.length === 1
            ? previous.node
            : nest(own);
        next.push({ key: `${index}:${own.at(-1)?.hash}`, final, node });
      }
      blocks = next;
      made = nextMade;
      return blocks;
    },
    stats: () => ({ parses, characters }),
  };
}
