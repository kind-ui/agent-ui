import type { TokenizerExtension } from "marked";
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
import { type MdNode, toMdNode } from "./ast.js";
import { countFinalBlocks, type Split, splitBlocks } from "./split.js";

export interface MarkdownBlock {
  key: string;
  final: boolean;
  node: MdNode;
}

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
  stats(): { parses: number };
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
  const read = (text: string) => fromMarkdown(text, parse);
  let parses = 0;
  let split: Split | undefined;
  let nodes = new Map<string, MdNode>();
  let blocks: MarkdownBlock[] = [];

  return {
    set(source, streaming) {
      const previousSources = split?.blocks ?? [];
      split = splitBlocks(source, split, blockExtensions);
      const sources = split.blocks;
      const finalCount = streaming ? countFinalBlocks(sources) : sources.length;
      const next = new Map<string, MdNode>();
      blocks = sources.map((block, index) => {
        const final = index < finalCount;
        const previous = blocks[index];
        if (final && previous?.final && previousSources[index] === block) return previous;
        const key = `${index}:${fnv1a32hex(block)}`;
        // Trailing blank lines don't change a block's tree, so a block that just ended is not parsed again.
        const trimmed = block.replace(/\n+$/, "");
        // remend never touches final blocks (spec §6).
        const text =
          streaming && index === sources.length - 1
            ? remend(trimmed, { katex: false, linkMode: "text-only" })
            : trimmed;
        let node = nodes.get(text) ?? next.get(text);
        if (!node) {
          parses += 1;
          node = toMdNode(text, read);
        }
        next.set(text, node);
        return previous?.key === key && previous.final === final && previous.node === node
          ? previous
          : { key, final, node };
      });
      nodes = next;
      return blocks;
    },
    stats: () => ({ parses }),
  };
}
