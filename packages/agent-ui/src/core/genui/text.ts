import type { Parent, Root, RootContent } from "mdast";
import type { MarkdownExtension } from "../markdown/index.js";

// A2UI's Text takes "simple Markdown formatting (i.e. without HTML, images, or links)": a link shows its text and an
// image its description.
function plain(node: RootContent, headingLevel: number): RootContent[] {
  const inside = (nodes: readonly RootContent[]) => nodes.flatMap((child) => plain(child, headingLevel));
  switch (node.type) {
    case "link":
    case "linkReference":
      return inside(node.children);
    case "image":
    case "imageReference":
      return node.alt ? [{ type: "text", value: node.alt }] : [];
    default:
      if (node.type === "heading")
        node.depth = Math.min(node.depth + headingLevel - 1, 6) as typeof node.depth;
      if ("children" in node) (node as Parent).children = inside((node as Parent).children);
      return [node];
  }
}

/** Headings start at `headingLevel`, under the ones around the surface; `genui.css` sizes them by their `#` count. */
export const plainText = (headingLevel: number): MarkdownExtension => ({
  fromMarkdown: {
    transforms: [
      (tree: Root) => {
        tree.children = tree.children.flatMap((node) => plain(node, headingLevel));
      },
    ],
  },
});
