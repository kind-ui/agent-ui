import {
  type Diagram,
  type Highlight,
  type MarkdownBlock,
  type MarkdownCode,
  type MarkdownHeading,
  type MarkdownImage,
  type MarkdownInlineCode,
  type MarkdownLink,
  type MarkdownList,
  type MarkdownOptions,
  type MarkdownTableNode,
  type MdNode,
  markdownCode,
  markdownDetailsPrimitive,
  markdownHeading,
  markdownImage,
  markdownInlineCode,
  markdownLink,
  markdownList,
  markdownMathPrimitive,
  markdownTable,
  markdownViewPrimitive,
  type Typeset,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import {
  type Component,
  type DefineComponent,
  defineComponent,
  h,
  inject,
  type PropType,
  provide,
  type VNodeChild,
} from "vue";
import { CodeBlock } from "./code-block.js";
import { useMessages, withProvided } from "./internal/messages.js";
import { MarkdownTable } from "./markdown-table.js";

const parts = createParts(markdownViewPrimitive, { root: "div" });
const math = createParts(markdownMathPrimitive, { root: "span" });
const details = createParts(markdownDetailsPrimitive, {
  root: "div",
  trigger: "button",
  summary: "span",
  content: "div",
});

export type MarkdownLinkProps = MarkdownLink;
export type MarkdownImageProps = MarkdownImage;
export type MarkdownInlineCodeProps = MarkdownInlineCode;
export type MarkdownCodeProps = MarkdownCode;
export type MarkdownHeadingProps = MarkdownHeading;
export type MarkdownListProps = MarkdownList;
export type MarkdownTableNodeProps = MarkdownTableNode;

/**
 * What renders each kind of node instead of the default, each a component taking the matching props; the content of a
 * link, a heading or a list, and a table's `thead` and `tbody`, are its default slot. Define each one outside the
 * component that passes it.
 */
export type MarkdownComponents = {
  link?: Component<MarkdownLinkProps>;
  image?: Component<MarkdownImageProps>;
  inlineCode?: Component<MarkdownInlineCodeProps>;
  code?: Component<MarkdownCodeProps>;
  heading?: Component<MarkdownHeadingProps>;
  list?: Component<MarkdownListProps>;
  table?: Component<MarkdownTableNodeProps>;
};

type Context = {
  highlight: Highlight | undefined;
  streaming: boolean;
  typeset: Typeset | undefined;
  diagrams: Record<string, Diagram>;
  components: MarkdownComponents;
  codeLabel: string;
  tableLabel: string;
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
  const { components } = context;
  switch (node.type) {
    case "text":
      return node.value;
    case "paragraph":
      return h("p", { key }, children(node, context));
    case "heading":
      if (components.heading) {
        return h(components.heading, { key, ...markdownHeading(node) }, () => children(node, context));
      }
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
      return components.inlineCode
        ? h(components.inlineCode, { key, ...markdownInlineCode(node) })
        : h("code", { key }, node.value);
    case "code": {
      const { meta, ...props } = markdownCode(node, context);
      return components.code
        ? h(components.code, { key, ...props, meta })
        : h(CodeBlock, { key, "aria-label": context.codeLabel, ...props });
    }
    case "math":
      return h(math.Root, { key, tex: node.value, display: node.display, typeset: context.typeset });
    case "link":
      if (components.link) {
        return h(components.link, { key, ...markdownLink(node) }, () => children(node, context));
      }
      return node.url === null
        ? h("span", { key }, children(node, context))
        : h("a", { key, href: node.url }, children(node, context));
    case "image":
      if (components.image) return h(components.image, { key, ...markdownImage(node) });
      return node.url === null
        ? h("span", { key }, node.alt)
        : h("img", { key, src: node.url, alt: node.alt });
    case "details":
      return h(details.Root, { key, defaultOpen: node.open }, () => [
        h(details.Trigger, null, () =>
          h(details.Summary, null, () => children({ children: node.summary }, context)),
        ),
        h(details.Content, null, () =>
          h(
            "div",
            node.blocks.map((block, index) =>
              h(Block, {
                key: index,
                block,
                streaming: context.streaming && !block.final,
                components,
                codeLabel: context.codeLabel,
                tableLabel: context.tableLabel,
              }),
            ),
          ),
        ),
      ]);
    case "list":
      if (components.list)
        return h(components.list, { key, ...markdownList(node) }, () => children(node, context));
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
      const rows = () => [
        h("thead", head ? [row(head, node.align, "th", 0, context)] : []),
        h(
          "tbody",
          body.map((bodyRow, index) => row(bodyRow, node.align, "td", index, context)),
        ),
      ];
      if (components.table)
        return h(components.table, { key, ...markdownTable(node, context.tableLabel) }, rows);
      return h(
        MarkdownTable,
        {
          key,
          "aria-label": context.tableLabel,
          markdown: node.markdown,
          style: { "--kind-markdown-table-columns": node.align.length },
        },
        rows,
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

type Renderers = Omit<Context, "streaming" | "components" | "codeLabel" | "tableLabel">;
const RENDERERS = Symbol("kind-markdown-renderers");

// A final block is the same object on every append, so it renders again only with other `components`. `highlight` comes through a holder,
// not a prop: code blocks read it when they ask for tokens, so a new function each render doesn't render them again.
const Block = defineComponent({
  name: "MarkdownBlock",
  props: {
    block: { type: Object as PropType<MarkdownBlock>, required: true },
    streaming: { type: Boolean, required: true },
    components: { type: Object as PropType<MarkdownComponents>, required: true },
    codeLabel: { type: String, required: true },
    tableLabel: { type: String, required: true },
  },
  setup(props) {
    const renderers = inject(RENDERERS) as Renderers;
    return () =>
      h(
        "div",
        { "data-block-key": props.block.key, dir: "auto" },
        children(props.block.node as { children: MdNode[] }, {
          ...renderers,
          streaming: props.streaming,
          components: props.components,
          codeLabel: props.codeLabel,
          tableLabel: props.tableLabel,
        }),
      );
  },
});

type MarkdownSlotState = Context & { blocks: MarkdownBlock[] };

export type MarkdownProps = Omit<MarkdownOptions, "components"> & { components?: MarkdownComponents };

/**
 * Renders `source` as it streams in, with code blocks, tables and details, math and diagrams through `extensions`,
 * and your own links, images and code through `components`.
 */
export const Markdown = defineComponent({
  name: "Markdown",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    const messages = useMessages();
    const renderers: Renderers = { highlight: undefined, typeset: undefined, diagrams: {} };
    provide(RENDERERS, renderers);
    return () =>
      h(parts.Root, withProvided(attrs, messages), {
        ...slots,
        default: ({ state }: { state: MarkdownSlotState }) => {
          Object.assign(renderers, {
            highlight: state.highlight,
            typeset: state.typeset,
            diagrams: state.diagrams,
          });
          // Keyed by place, not `block.key`, which changes with the streaming tail's text, so the tail updates in place.
          return state.blocks.map((block, index) =>
            h(Block, {
              key: index,
              block,
              streaming: state.streaming && !block.final,
              components: state.components,
              codeLabel: state.codeLabel,
              tableLabel: state.tableLabel,
            }),
          );
        },
      });
  },
}) as unknown as DefineComponent<MarkdownProps>;
