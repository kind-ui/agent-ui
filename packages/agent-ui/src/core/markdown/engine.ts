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
import { type Flow, type MdNode, nest, openDetails, toFlow } from "./ast.js";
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
  let flows = new Map<string, Flow[]>();
  let blocks: MarkdownBlock[] = [];
  // What each block was made from: one source block, or those a `<details>` runs through.
  let made: { sources: string[]; flows: Flow[][]; closed: boolean }[] = [];

  return {
    set(source, streaming) {
      split = splitBlocks(source, split, blockExtensions);
      const { blocks: sources } = split;
      const finalCount = streaming ? countFinalBlocks(sources) : sources.length;
      const nextFlows = new Map<string, Flow[]>();
      const flowOf = (index: number): Flow[] => {
        // Trailing blank lines don't change a block's tree, so a block that just ended is not parsed again.
        const trimmed = (sources[index] ?? "").replace(/\n+$/, "");
        // remend never touches final blocks (spec §6).
        const text =
          streaming && index === sources.length - 1
            ? remend(trimmed, { katex: false, linkMode: "text-only" })
            : trimmed;
        let flow = flows.get(text) ?? nextFlows.get(text);
        if (!flow) {
          parses += 1;
          flow = toFlow(text, read);
        }
        nextFlows.set(text, flow);
        return flow;
      };

      const next: MarkdownBlock[] = [];
      const nextMade: typeof made = [];
      for (let start = 0; start < sources.length; ) {
        const index = next.length;
        const previous = blocks[index];
        const last = made[index];
        const end = start + (last?.sources.length ?? 0);
        if (
          previous?.final &&
          (last?.closed || end === sources.length) &&
          last?.sources.every((block, at) => sources[start + at] === block) &&
          end <= finalCount
        ) {
          next.push(previous);
          nextMade.push(last);
          start = end;
          continue;
        }
        const from: Flow[][] = [];
        const first = start;
        let open = 0;
        do {
          const flow = flowOf(start);
          from.push(flow);
          open = openDetails(flow, open);
          start += 1;
        } while (open > 0 && start < sources.length);
        const own = sources.slice(first, start);
        const final = start <= finalCount && (open === 0 || !streaming);
        const key = `${index}:${fnv1a32hex(own.join(""))}`;
        const same = last?.flows.length === from.length && last.flows.every((flow, at) => flow === from[at]);
        if (previous && same && previous.key === key && previous.final === final) next.push(previous);
        else {
          const node =
            previous && same ? previous.node : { type: "root" as const, children: nest(from.flat()) };
          next.push({ key, final, node });
        }
        nextMade.push({ sources: own, flows: from, closed: open === 0 });
      }
      flows = nextFlows;
      blocks = next;
      made = nextMade;
      return blocks;
    },
    stats: () => ({ parses }),
  };
}
