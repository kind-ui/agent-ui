import type { Nodes, Root } from "mdast";
import { definitions } from "mdast-util-definitions";
import type {} from "mdast-util-math";
import { sanitizeUri } from "micromark-util-sanitize-uri";

type Parent<T extends string> = { type: T; children: MdNode[] };

export type MdNode =
  | Parent<"root" | "paragraph" | "emphasis" | "strong" | "delete" | "blockquote" | "tableRow" | "tableCell">
  | (Parent<"heading"> & { depth: 1 | 2 | 3 | 4 | 5 | 6 })
  | { type: "text" | "inlineCode"; value: string }
  | { type: "code"; lang?: string; value: string; open?: true }
  | { type: "math"; value: string; display: boolean }
  | (Parent<"link"> & { url: string | null })
  | { type: "image"; url: string | null; alt: string }
  | (Parent<"list"> & { ordered: boolean; start?: number })
  | (Parent<"listItem"> & { checked?: boolean })
  | (Parent<"table"> & { align: ("left" | "right" | "center" | null)[] })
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

/** Converts the tree `fromMarkdown` read from `source`, which math and fences are checked against. */
export function toMdNode(tree: Root, source: string): MdNode {
  const define = definitions(tree);
  const raw = (node: Nodes) => source.slice(node.position?.start.offset, node.position?.end.offset);

  const children = (node: { children: Nodes[] }): MdNode[] => node.children.flatMap(convert);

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
      case "blockquote":
      case "tableRow":
      case "tableCell":
        return [{ type: node.type, children: children(node) }];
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
        return [{ type: "link", url: sanitizeUrl(node.url), children: children(node) }];
      case "linkReference":
        return [
          { type: "link", url: sanitizeUrl(define(node.identifier)?.url ?? ""), children: children(node) },
        ];
      case "image":
        return [{ type: "image", url: sanitizeUrl(node.url), alt: node.alt ?? "" }];
      case "imageReference":
        return [{ type: "image", url: sanitizeUrl(define(node.identifier)?.url ?? ""), alt: node.alt ?? "" }];
      case "list":
        return [
          node.ordered && typeof node.start === "number"
            ? { type: "list", ordered: true, start: node.start, children: children(node) }
            : { type: "list", ordered: node.ordered === true, children: children(node) },
        ];
      case "listItem":
        return [
          typeof node.checked === "boolean"
            ? { type: "listItem", checked: node.checked, children: children(node) }
            : { type: "listItem", children: children(node) },
        ];
      case "table":
        return [{ type: "table", align: node.align ?? [], children: children(node) }];
      case "thematicBreak":
      case "break":
        return [{ type: node.type }];
      case "footnoteReference":
        return [{ type: "text", value: `[^${node.label ?? node.identifier}]` }];
      case "footnoteDefinition":
        return children(node);
      default:
        return [];
    }
  }

  return { type: "root", children: children(tree) };
}
