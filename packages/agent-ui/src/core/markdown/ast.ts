import type { Nodes, Root } from "mdast";
import { definitions } from "mdast-util-definitions";
import type {} from "mdast-util-math";
import { toString as plainText } from "mdast-util-to-string";
import { type DetailsTag, detailsTags } from "./details.js";
import { sanitizeUrl } from "./url.js";

type Parent<T extends string> = { type: T; children: MdNode[] };
type Details = { type: "details"; open: boolean; summary: MdNode[]; blocks: MarkdownBlock[] };
type Target = { url: string; title?: string | null | undefined };

export type MdNode =
  | Parent<"root" | "paragraph" | "emphasis" | "strong" | "delete" | "blockquote" | "tableRow" | "tableCell">
  | (Parent<"heading"> & { depth: 1 | 2 | 3 | 4 | 5 | 6 })
  | { type: "text"; value: string }
  | { type: "inlineCode"; value: string; linked?: true }
  | { type: "code"; lang?: string; meta?: string; value: string; open?: true }
  | { type: "math"; value: string; display: boolean }
  | (Parent<"link"> & { url: string | null; source: string; title?: string; text: string })
  | { type: "image"; url: string | null; source: string; title?: string; alt: string; linked?: true }
  | Details
  | (Parent<"list"> & { ordered: boolean; start?: number })
  | (Parent<"listItem"> & { checked?: boolean })
  | (Parent<"table"> & { align: ("left" | "right" | "center" | null)[]; markdown: string })
  | { type: "thematicBreak" | "break" };

// A fence still waiting for its closing line: the content runs to the end of the block.
function isOpenFence(raw: string): boolean {
  const fence = /^[ \t]*(`{3,}|~{3,}|\${2,})/.exec(raw)?.[1];
  if (!fence) return false;
  const last = raw.slice(raw.lastIndexOf("\n") + 1).replace(/^[ \t>]*/, "");
  return !raw.includes("\n") || !(last.startsWith(fence) && /^(.)\1*[ \t]*$/.test(last));
}

// `$5 and $10` isn't math: a `$` opening or closing math sits against its formula, and no digit follows the close.
function isDollarMath(raw: string, value: string, after: string | undefined): boolean {
  return raw.startsWith("$$") || (!/^\s|\s$/.test(value) && !/\d/.test(after ?? ""));
}

// What remend writes for the URL of an image still streaming in.
const incompleteImage = "streamdown:incomplete-image";

/** A block of the document, or of a `<details>`: `final` once more text can't change it, and then the same object. */
export interface MarkdownBlock {
  key: string;
  final: boolean;
  node: MdNode;
}

const target = ({ url, title }: Target = { url: "" }) => ({
  url: sanitizeUrl(url),
  source: url === incompleteImage ? "" : url,
  ...(title ? { title } : {}),
});

const linkProtocol = /^(?:https?:\/\/[^/\\\s?#]|mailto:)/i;

// What browsers title a `<details>` without a summary.
const untitled: MdNode[] = [{ type: "text", value: "Details" }];

const delimiters = { left: ":---", right: "---:", center: ":---:" };

// Tags models put around a summary's words, which show without them.
const formatting = /^<\/?(?:b|strong|i|em|u|code|span|p|h[1-6])(?:\s[^<>]*)?>$/i;

type RootNode = Parent<"root">;

/** A source block's nodes, with the `<details>` tags between them, which may close in a later block. */
export type Flow =
  | RootNode
  | { type: "details-open"; open: boolean }
  | { type: "details-summary"; children: MdNode[]; stray: RootNode }
  | { type: "details-summary-end" | "details-close"; stray: RootNode };

/** A source block's flow, and what its blocks inside a `<details>` need: whether it's final, and its text's hash. */
export type Piece = { flow: Flow[]; final: boolean; hash: string };

const root = (children: MdNode[]): RootNode => ({ type: "root", children });

// What the last `nest` made from each part of a flow, so a part that didn't change keeps its block and its details.
const madeBlocks = new WeakMap<RootNode, MarkdownBlock>();
const madeDetails = new WeakMap<Flow, { details: Details; root: RootNode }>();

const sameBlocks = (a: readonly MarkdownBlock[], b: readonly MarkdownBlock[]) =>
  a.length === b.length && a.every((block, index) => block === b[index]);

/**
 * The nodes `pieces` make, with those between a `<details>` and its `</details>` moved into it as blocks of its own.
 * One still open runs to the end, and grows by a block while its earlier ones stay the same objects.
 */
export function nest(pieces: readonly Piece[]): RootNode {
  type Open = { tag: Extract<Flow, { type: "details-open" }>; summary: MdNode[]; blocks: MarkdownBlock[] };
  const children: MdNode[] = [];
  const open: Open[] = [];

  const add = (node: RootNode, final: boolean, hash: string) => {
    const blocks = open.at(-1)?.blocks;
    if (!blocks) {
      children.push(...node.children);
      return;
    }
    const key = `${blocks.length}:${hash}`;
    let block = madeBlocks.get(node);
    if (block?.key !== key || block.final !== final) {
      block = { key, final, node };
      madeBlocks.set(node, block);
    }
    blocks.push(block);
  };

  const close = (final: boolean, hash: string) => {
    const { tag, summary, blocks } = open.pop() as Open;
    let made = madeDetails.get(tag);
    if (!made || made.details.summary !== summary || !sameBlocks(made.details.blocks, blocks)) {
      const details: Details = { type: "details", open: tag.open, summary, blocks };
      made = { details, root: root([details]) };
      madeDetails.set(tag, made);
    }
    add(made.root, final, hash);
  };

  for (const { flow, final, hash } of pieces) {
    for (const item of flow) {
      const current = open.at(-1);
      switch (item.type) {
        case "root":
          add(item, final, hash);
          break;
        case "details-open":
          open.push({ tag: item, summary: untitled, blocks: [] });
          break;
        case "details-summary":
          if (current?.summary !== untitled) add(item.stray, final, hash);
          else if (item.children.length > 0) current.summary = item.children;
          break;
        case "details-summary-end":
          if (!current) add(item.stray, final, hash);
          break;
        case "details-close":
          if (current) close(final, hash);
          else add(item.stray, final, hash);
      }
    }
  }
  while (open.length > 0) close(false, "open");
  return root(children);
}

/** How many `<details>` are open after `flow`, given how many were before it. */
export const openDetails = (flow: readonly Flow[], before: number): number =>
  flow.reduce((open, { type }) => {
    if (type === "details-open") return open + 1;
    return type === "details-close" ? Math.max(0, open - 1) : open;
  }, before);

/**
 * Converts the tree `parse` reads from `source`, which math and fences are checked against. Markdown that sits in a
 * `<details>` without a blank line around it is HTML in that tree, so `parse` reads it again on its own. `inSummary`
 * reads a summary's words: they show in a button, so a link there keeps only its own words.
 */
export function toFlow(source: string, parse: (source: string) => Root, inSummary = false): Flow[] {
  const tree = parse(source);
  const define = definitions(tree);
  const raw = (node: Nodes) => source.slice(node.position?.start.offset, node.position?.end.offset);

  let links = inSummary ? 1 : 0;
  const linked = () => (links > 0 ? { linked: true as const } : {});

  const children = (node: { children: Nodes[] }): MdNode[] => node.children.flatMap(convert);

  const stray = (value: string) => root([{ type: "text", value }]);

  function flow(node: { children: Nodes[] }): Flow[] {
    const items: Flow[] = [];
    for (const child of node.children) {
      const found = child.type === "html" ? detailsTags(child.value) : [];
      if (found.length > 0) {
        items.push(...found.flatMap(tagFlow));
        continue;
      }
      const last = items.at(-1);
      if (last?.type === "root") last.children.push(...convert(child));
      else items.push(root(convert(child)));
    }
    return items;
  }

  const nested = (node: { children: Nodes[] }): MdNode[] =>
    nest([{ flow: flow(node), final: false, hash: "" }]).children;

  function tagFlow(tag: DetailsTag): Flow[] {
    switch (tag.type) {
      case "open":
        return [{ type: "details-open", open: tag.open }];
      case "summary": {
        // A heading's text is inline whatever it starts with, so "1. Install" isn't a list.
        const [words] = toFlow(`# ${tag.words.trim().replace(/\s+/g, " ")}`, parse, true);
        const heading = words?.type === "root" ? words.children[0] : undefined;
        return [
          {
            type: "details-summary",
            children: heading?.type === "heading" ? heading.children : [],
            stray: stray(tag.raw),
          },
        ];
      }
      case "text":
        return toFlow(tag.raw, parse);
      default:
        return [{ type: `details-${tag.type}`, stray: stray(tag.raw) }];
    }
  }

  function link(node: { children: Nodes[] } & Nodes, to: Target | undefined): MdNode[] {
    if (inSummary) return children(node);
    links += 1;
    const converted = children(node);
    links -= 1;
    const destination = target(to);
    return [
      {
        type: "link",
        ...destination,
        url:
          destination.url && linkProtocol.test(destination.url) && URL.canParse(destination.url)
            ? destination.url
            : null,
        text: plainText(node),
        children: converted,
      },
    ];
  }

  const image = (alt: string | null | undefined, to: Target | undefined): MdNode[] => [
    { type: "image", ...target(to), alt: alt ?? "", ...linked() },
  ];

  function convert(node: Nodes): MdNode[] {
    switch (node.type) {
      case "paragraph": {
        const [only] = node.children;
        // `$$…$$` alone on its lines shows as a display formula, as a `$$` fence does.
        if (node.children.length === 1 && only?.type === "inlineMath" && raw(only).startsWith("$$")) {
          return [{ type: "math", value: only.value, display: true }];
        }
        return [{ type: "paragraph", children: children(node) }];
      }
      case "emphasis":
      case "strong":
      case "delete":
      case "tableRow":
      case "tableCell":
        return [{ type: node.type, children: children(node) }];
      case "blockquote":
        return [{ type: "blockquote", children: nested(node) }];
      case "heading":
        return [{ type: "heading", depth: node.depth, children: children(node) }];
      case "text":
        return [{ type: "text", value: node.value }];
      case "inlineCode":
        return [{ type: "inlineCode", value: node.value, ...linked() }];
      case "html":
        if (inSummary && formatting.test(node.value)) return [];
        return [{ type: "text", value: node.value }];
      case "code":
        return [
          {
            type: "code",
            ...(node.lang ? { lang: node.lang } : {}),
            ...(node.meta ? { meta: node.meta } : {}),
            value: node.value,
            ...(isOpenFence(raw(node)) ? { open: true as const } : {}),
          },
        ];
      case "math":
        // A `$$` without its closing `$$` yet stays text, so a formula never shows half typeset.
        return isOpenFence(raw(node))
          ? [{ type: "paragraph", children: [{ type: "text", value: raw(node) }] }]
          : [{ type: "math", value: node.value, display: true }];
      case "inlineMath":
        return isDollarMath(raw(node), node.value, source[node.position?.end.offset ?? 0])
          ? [{ type: "math", value: node.value, display: false }]
          : [{ type: "text", value: raw(node) }];
      case "link":
        return link(node, node);
      case "linkReference":
        return link(node, define(node.identifier));
      case "image":
        return image(node.alt, node);
      case "imageReference":
        return image(node.alt, define(node.identifier));
      case "list":
        return [
          node.ordered && typeof node.start === "number"
            ? { type: "list", ordered: true, start: node.start, children: children(node) }
            : { type: "list", ordered: node.ordered === true, children: children(node) },
        ];
      case "listItem":
        return [
          typeof node.checked === "boolean"
            ? { type: "listItem", checked: node.checked, children: nested(node) }
            : { type: "listItem", children: nested(node) },
        ];
      case "table": {
        const align = node.align ?? [];
        const [head = "", ...body] = node.children.map(raw);
        const delimiter = `| ${align.map((side) => (side ? delimiters[side] : "---")).join(" | ")} |`;
        return [
          { type: "table", align, markdown: [head, delimiter, ...body].join("\n"), children: children(node) },
        ];
      }
      case "thematicBreak":
      case "break":
        return [{ type: node.type }];
      case "footnoteReference":
        return [{ type: "text", value: `[^${node.label ?? node.identifier}]` }];
      case "footnoteDefinition":
        return nested(node);
      default:
        return [];
    }
  }

  return flow(tree);
}
