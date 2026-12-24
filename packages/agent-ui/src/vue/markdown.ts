import {
  type Diagram,
  type Highlight,
  type MarkdownBlock,
  type MdNode,
  markdownMathPrimitive,
  markdownViewPrimitive,
  type Typeset,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, h, inject, type PropType, provide, type VNodeChild } from "vue";
import { CodeBlock } from "./code-block.js";
import { MarkdownTable } from "./markdown-table.js";

const parts = createParts(markdownViewPrimitive, { root: "div" });
const math = createParts(markdownMathPrimitive, { root: "span" });

type Context = {
  highlight: Highlight | undefined;
  streaming: boolean;
  typeset: Typeset | undefined;
  diagrams: Record<string, Diagram>;
};
type Row = { children: MdNode[] };
type Align = Extract<MdNode, { type: "table" }>["align"];

// Nodes have no identity but their place in a parsed block, so they're keyed by index.
const children = (node: { children: MdNode[] }, context: Context): VNodeChild[] =>
  node.children.map((child, index) => render(child, index, context));

const row = (node: Row, align: Align, cell: "th" | "td", key: number, context: Context) =>
  h(
    "tr",
    { key },
    node.children.map((child, index) =>
      h(
        cell,
        { key: index, "data-align": align[index] ?? undefined },
        child.type === "tableCell" ? children(child, context) : undefined,
      ),
    ),
  );

function render(node: MdNode, key: number, context: Context): VNodeChild {
  switch (node.type) {
    case "text":
      return node.value;
    case "paragraph":
      return h("p", { key }, children(node, context));
    case "heading":
      return h(`h${node.depth}`, { key }, children(node, context));
    case "emphasis":
      return h("em", { key }, children(node, context));
    case "strong":
      return h("strong", { key }, children(node, context));
    case "delete":
      return h("del", { key }, children(node, context));
    case "blockquote":
      return h("blockquote", { key }, children(node, context));
    case "inlineCode":
      return h("code", { key }, node.value);
    case "code":
      return h(CodeBlock, {
        key,
        "aria-label": "Code",
        code: node.value,
        language: node.lang,
        highlight: context.highlight,
        streaming: context.streaming,
        diagram: node.open || !node.lang ? undefined : context.diagrams[node.lang],
      });
    case "math":
      return h(math.Root, { key, tex: node.value, display: node.display, typeset: context.typeset });
    case "link":
      return node.url === null
        ? h("span", { key }, children(node, context))
        : h("a", { key, href: node.url }, children(node, context));
    case "image":
      return node.url === null
        ? h("span", { key }, node.alt)
        : h("img", { key, src: node.url, alt: node.alt });
    case "list":
      return node.ordered
        ? h("ol", { key, start: node.start }, children(node, context))
        : h("ul", { key }, children(node, context));
    case "listItem":
      return h("li", { key, "data-task": node.checked === undefined ? undefined : "" }, [
        node.checked === undefined
          ? null
          : h("input", { type: "checkbox", checked: node.checked, disabled: true, readonly: true }),
        ...children(node, context),
      ]);
    case "table": {
      const [head, ...body] = node.children as Row[];
      return h(
        MarkdownTable,
        { key, "aria-label": "Table", style: { "--kind-markdown-table-columns": node.align.length } },
        () => [
          h("thead", head ? [row(head, node.align, "th", 0, context)] : []),
          h(
            "tbody",
            body.map((bodyRow, index) => row(bodyRow, node.align, "td", index, context)),
          ),
        ],
      );
    }
    case "thematicBreak":
      return h("hr", { key });
    case "break":
      return h("br", { key });
    default:
      return null;
  }
}

type Renderers = Omit<Context, "streaming">;
const RENDERERS = Symbol("kind-markdown-renderers");

// A final block is the same object on every append, so it never renders again. `highlight` comes through a holder,
// not a prop: code blocks read it when they ask for tokens, so a new function each render doesn't render them again.
const Block = defineComponent({
  name: "MarkdownBlock",
  props: {
    block: { type: Object as PropType<MarkdownBlock>, required: true },
    streaming: { type: Boolean, required: true },
  },
  setup(props) {
    const renderers = inject(RENDERERS) as Renderers;
    return () =>
      h(
        "div",
        { "data-block-key": props.block.key, dir: "auto" },
        children(props.block.node as { children: MdNode[] }, { ...renderers, streaming: props.streaming }),
      );
  },
});

type MarkdownSlotState = Renderers & { blocks: MarkdownBlock[]; streaming: boolean };

/** Renders `source` as it streams in, with code blocks and tables, and math and diagrams through `extensions`. */
export const Markdown = defineComponent({
  name: "Markdown",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    const renderers: Renderers = { highlight: undefined, typeset: undefined, diagrams: {} };
    provide(RENDERERS, renderers);
    return () =>
      h(parts.Root, attrs, {
        ...slots,
        default: ({ state }: { state: MarkdownSlotState }) => {
          Object.assign(renderers, {
            highlight: state.highlight,
            typeset: state.typeset,
            diagrams: state.diagrams,
          });
          // Keyed by place, not `block.key`, which changes with the streaming tail's text, so the tail updates in place.
          return state.blocks.map((block, index) =>
            h(Block, { key: index, block, streaming: state.streaming && !block.final }),
          );
        },
      });
  },
});
