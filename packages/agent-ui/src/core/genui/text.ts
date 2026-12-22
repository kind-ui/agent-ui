import type { Parent, PhrasingContent, Root, RootContent } from "mdast";
import type { MarkdownExtension } from "../markdown/index.js";

// A2UI's Text takes "simple Markdown formatting (i.e. without HTML, images, or links)": a link shows its text, an
// image its description, and a heading is a strong paragraph, so a surface never adds a heading to the page outline.
function plain(node: RootContent): RootContent[] {
  switch (node.type) {
    case "link":
    case "linkReference":
      return node.children.flatMap(plain);
    case "image":
    case "imageReference":
      return node.alt ? [{ type: "text", value: node.alt }] : [];
    case "heading":
      return [
        {
          type: "paragraph",
          children: [{ type: "strong", children: node.children.flatMap(plain) as PhrasingContent[] }],
        },
      ];
    default:
      if ("children" in node) (node as Parent).children = (node as Parent).children.flatMap(plain);
      return [node];
  }
}

export const plainText: MarkdownExtension = {
  fromMarkdown: {
    transforms: [
      (tree: Root) => {
        tree.children = tree.children.flatMap(plain);
      },
    ],
  },
};
