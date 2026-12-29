"use client";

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
import { createParts } from "@ui-sdk/react/primitive";
import { type ComponentProps, type ComponentType, type CSSProperties, memo, type ReactNode } from "react";
import { CodeBlock } from "./code-block.js";
import { useMessages } from "./internal/messages.js";
import { MarkdownTable } from "./markdown-table.js";

const parts = createParts(markdownViewPrimitive, { root: "div" });
const math = createParts(markdownMathPrimitive, { root: "span" });
const details = createParts(markdownDetailsPrimitive, {
  root: "div",
  trigger: "button",
  summary: "span",
  content: "div",
});

export type MarkdownLinkProps = MarkdownLink & { children: ReactNode };
export type MarkdownImageProps = MarkdownImage;
export type MarkdownInlineCodeProps = MarkdownInlineCode;
export type MarkdownCodeProps = MarkdownCode;
export type MarkdownHeadingProps = MarkdownHeading & { children: ReactNode };
export type MarkdownListProps = MarkdownList & { children: ReactNode };
/** Its children are the `thead` and `tbody`, for a `MarkdownTable`. */
export type MarkdownTableNodeProps = MarkdownTableNode & { children: ReactNode };

/** What renders each kind of node instead of the default. Define each one outside the component that passes it. */
export type MarkdownComponents = {
  link?: ComponentType<MarkdownLinkProps>;
  image?: ComponentType<MarkdownImageProps>;
  inlineCode?: ComponentType<MarkdownInlineCodeProps>;
  code?: ComponentType<MarkdownCodeProps>;
  heading?: ComponentType<MarkdownHeadingProps>;
  list?: ComponentType<MarkdownListProps>;
  table?: ComponentType<MarkdownTableNodeProps>;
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
const children = (node: { children: MdNode[] }, context: Context): ReactNode[] =>
  node.children.map((child, index) => render(child, index, context));

const row = (node: Row, align: Align, Cell: "th" | "td", key: number, context: Context) => (
  <tr key={key}>
    {node.children.map((cell, index) => (
      <Cell key={index} data-align={align[index] ?? undefined}>
        {cell.type === "tableCell" ? children(cell, context) : null}
      </Cell>
    ))}
  </tr>
);

function render(node: MdNode, key: number, context: Context): ReactNode {
  const { components } = context;
  switch (node.type) {
    case "text":
      return node.value;
    case "paragraph":
      return <p key={key}>{children(node, context)}</p>;
    case "heading": {
      if (components.heading) {
        return (
          <components.heading key={key} {...markdownHeading(node)}>
            {children(node, context)}
          </components.heading>
        );
      }
      const Heading = `h${node.depth}` as const;
      return <Heading key={key}>{children(node, context)}</Heading>;
    }
    case "emphasis":
      return <em key={key}>{children(node, context)}</em>;
    case "strong":
      return <strong key={key}>{children(node, context)}</strong>;
    case "delete":
      return <del key={key}>{children(node, context)}</del>;
    case "blockquote":
      return <blockquote key={key}>{children(node, context)}</blockquote>;
    case "inlineCode":
      return components.inlineCode ? (
        <components.inlineCode key={key} {...markdownInlineCode(node)} />
      ) : (
        <code key={key}>{node.value}</code>
      );
    case "code": {
      const props = markdownCode(node, context);
      if (components.code) return <components.code key={key} {...props} />;
      const { meta: _meta, ...codeBlock } = props;
      return <CodeBlock key={key} aria-label={context.codeLabel} {...codeBlock} />;
    }
    case "math":
      return (
        <math.Root
          key={key}
          tex={node.value}
          display={node.display}
          {...(context.typeset ? { typeset: context.typeset } : {})}
        />
      );
    case "link":
      if (components.link) {
        return (
          <components.link key={key} {...markdownLink(node)}>
            {children(node, context)}
          </components.link>
        );
      }
      return node.url === null ? (
        <span key={key}>{children(node, context)}</span>
      ) : (
        <a key={key} href={node.url}>
          {children(node, context)}
        </a>
      );
    case "image":
      if (components.image) return <components.image key={key} {...markdownImage(node)} />;
      return node.url === null ? (
        <span key={key}>{node.alt}</span>
      ) : (
        <img key={key} src={node.url} alt={node.alt} />
      );
    case "details":
      return (
        <details.Root key={key} defaultOpen={node.open}>
          <details.Trigger>
            <details.Summary>{children({ children: node.summary }, context)}</details.Summary>
          </details.Trigger>
          <details.Content>
            <div>
              {node.blocks.map((block, index) => (
                <Block key={index} block={block} {...context} streaming={context.streaming && !block.final} />
              ))}
            </div>
          </details.Content>
        </details.Root>
      );
    case "list":
      if (components.list) {
        return (
          <components.list key={key} {...markdownList(node)}>
            {children(node, context)}
          </components.list>
        );
      }
      return node.ordered ? (
        <ol key={key} start={node.start}>
          {children(node, context)}
        </ol>
      ) : (
        <ul key={key}>{children(node, context)}</ul>
      );
    case "listItem":
      return (
        <li key={key} data-task={node.checked === undefined ? undefined : ""}>
          {node.checked === undefined ? null : (
            <input type="checkbox" checked={node.checked} disabled readOnly />
          )}
          {children(node, context)}
        </li>
      );
    case "table": {
      const [head, ...body] = node.children as Row[];
      const rows = (
        <>
          <thead>{head && row(head, node.align, "th", 0, context)}</thead>
          <tbody>{body.map((bodyRow, index) => row(bodyRow, node.align, "td", index, context))}</tbody>
        </>
      );
      if (components.table) {
        return (
          <components.table key={key} {...markdownTable(node, context.tableLabel)}>
            {rows}
          </components.table>
        );
      }
      return (
        <MarkdownTable
          key={key}
          aria-label={context.tableLabel}
          markdown={node.markdown}
          style={{ "--kind-markdown-table-columns": node.align.length } as CSSProperties}
        >
          {rows}
        </MarkdownTable>
      );
    }
    case "thematicBreak":
      return <hr key={key} />;
    case "break":
      return <br key={key} />;
    default:
      return null;
  }
}

// A final block is the same object on every append, inside a `<details>` too, so it renders again only with other
// `components`. Code blocks read `highlight` when they ask for tokens, so a new function each render doesn't render
// them again either.
const Block = memo(
  function Block({ block, ...context }: { block: MarkdownBlock } & Context) {
    return (
      <div data-block-key={block.key} dir="auto">
        {children(block.node as { children: MdNode[] }, context)}
      </div>
    );
  },
  (before, after) =>
    before.block === after.block &&
    before.streaming === after.streaming &&
    before.components === after.components &&
    before.codeLabel === after.codeLabel &&
    before.tableLabel === after.tableLabel,
);

export type MarkdownProps = Omit<ComponentProps<typeof parts.Root>, "children" | "components"> & {
  components?: MarkdownComponents;
};

/**
 * Renders `source` as it streams in, with code blocks, tables and details, math and diagrams through `extensions`,
 * and your own links, images and code through `components`.
 */
export function Markdown(props: MarkdownProps) {
  const messages = useMessages();
  return (
    <parts.Root {...props} messages={props.messages ?? messages}>
      {({ blocks, highlight, streaming, typeset, diagrams, components, codeLabel, tableLabel }) =>
        blocks.map((block, index) => (
          // Keyed by place, not `block.key`, which changes with the streaming tail's text, so the tail updates in place.
          <Block
            key={index}
            block={block}
            highlight={highlight}
            streaming={streaming && !block.final}
            typeset={typeset}
            diagrams={diagrams}
            components={components as MarkdownComponents}
            codeLabel={codeLabel}
            tableLabel={tableLabel}
          />
        ))
      }
    </parts.Root>
  );
}
