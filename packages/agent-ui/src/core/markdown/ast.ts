import type { Nodes, Root } from "mdast";
import { definitions } from "mdast-util-definitions";
import type {} from "mdast-util-math";
import { toString as plainText } from "mdast-util-to-string";
import { sanitizeUri } from "micromark-util-sanitize-uri";
import { detailsPieces } from "./details.js";

type Parent<T extends string> = { type: T; children: MdNode[] };
type Details = Parent<"details"> & { open: boolean; summary: MdNode[] };
type Target = { url: string; title?: string | null | undefined };

export type MdNode =
  | Parent<"root" | "paragraph" | "emphasis" | "strong" | "delete" | "blockquote" | "tableRow" | "tableCell">
  | (Parent<"heading"> & { depth: 1 | 2 | 3 | 4 | 5 | 6 })
  | { type: "text" | "inlineCode"; value: string }
  | { type: "code"; lang?: string; meta?: string; value: string; open?: true }
  | { type: "math"; value: string; display: boolean }
  | (Parent<"link"> & { url: string | null; source: string; title?: string; text: string })
  | { type: "image"; url: string | null; source: string; title?: string; alt: string; linked?: true }
  | Details
  | (Parent<"list"> & { ordered: boolean; start?: number })
  | (Parent<"listItem"> & { checked?: boolean })
  | (Parent<"table"> & { align: ("left" | "right" | "center" | null)[]; markdown: string })
  | { type: "thematicBreak" | "break" };

const safeProtocol = /^(https?|mailto)$/i;

// micromark's own check: relative URLs pass, any other scheme must be allowed. Returns null for an unsafe URL.
export function sanitizeUrl(url: string): string | null {
  return sanitizeUri(url, safeProtocol) === "" ? null : url;
}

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

const target = ({ url, title }: Target = { url: "" }) => ({
  url: sanitizeUrl(url),
  source: url,
  ...(title ? { title } : {}),
});

// What browsers title a `<details>` without a summary.
const untitled: MdNode[] = [{ type: "text", value: "Details" }];

const delimiters = { left: ":---", right: "---:", center: ":---:" };

// A link in a summary would sit inside its button, so only its words show.
const summaryNodes = (nodes: MdNode[]): MdNode[] =>
  nodes.flatMap((node): MdNode[] => {
    if (node.type === "link") return summaryNodes(node.children);
    if (node.type === "image") return [{ ...node, linked: true }];
    return "children" in node ? [{ ...node, children: summaryNodes(node.children) }] : [node];
  });

/**
 * Converts the tree `parse` read from `source`, which math and fences are checked against. `parse` also reads the
 * Markdown inside a `<details>` that has no blank line around it, which the tree holds as HTML.
 */
export function toMdNode(source: string, parse: (source: string) => Root): Parent<"root"> {
  const tree = parse(source);
  const define = definitions(tree);
  const raw = (node: Nodes) => source.slice(node.position?.start.offset, node.position?.end.offset);

  let links = 0;

  const children = (node: { children: Nodes[] }): MdNode[] => node.children.flatMap(convert);

  // Blocks between a `<details>` and its `</details>` become its children. One still open runs to the end.
  function flow(node: { children: Nodes[] }): MdNode[] {
    const result: MdNode[] = [];
    const open: Details[] = [];
    const add = (nodes: MdNode[]) => (open.at(-1)?.children ?? result).push(...nodes);
    for (const child of node.children) {
      const pieces = child.type === "html" ? detailsPieces(child.value) : [];
      if (pieces.length === 0) add(convert(child));
      for (const piece of pieces) {
        const current = open.at(-1);
        if (piece.type === "open") {
          const details: Details = { type: "details", open: piece.open, summary: untitled, children: [] };
          add([details]);
          open.push(details);
        } else if (piece.type === "summary" && current?.summary === untitled) {
          if (!piece.value) continue;
          const [block] = toMdNode(piece.value, parse).children;
          current.summary = summaryNodes(
            block?.type === "paragraph" ? block.children : [{ type: "text", value: piece.value }],
          );
        } else if (piece.type === "close" && current) {
          open.pop();
        } else if (piece.type === "text") {
          add(toMdNode(piece.raw, parse).children);
        } else {
          add([{ type: "text", value: piece.raw }]);
        }
      }
    }
    return result;
  }

  function link(node: { children: Nodes[] } & Nodes, to: Target | undefined): MdNode[] {
    links += 1;
    const converted = children(node);
    links -= 1;
    return [{ type: "link", ...target(to), text: plainText(node), children: converted }];
  }

  const image = (alt: string | null | undefined, to: Target | undefined): MdNode[] => [
    { type: "image", ...target(to), alt: alt ?? "", ...(links > 0 ? { linked: true as const } : {}) },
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
        return [{ type: "blockquote", children: flow(node) }];
      case "heading":
        return [{ type: "heading", depth: node.depth, children: children(node) }];
      case "text":
      case "inlineCode":
        return [{ type: node.type, value: node.value }];
      case "html":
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
            ? { type: "listItem", checked: node.checked, children: flow(node) }
            : { type: "listItem", children: flow(node) },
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
        return flow(node);
      default:
        return [];
    }
  }

  return { type: "root", children: flow(tree) };
}
