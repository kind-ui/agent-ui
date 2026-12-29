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
import { type ComponentProps, Dynamic, type JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { type Component, createMemo, For, merge, untrack } from "solid-js";
import { CodeBlock } from "./code-block.js";
import { withMessages } from "./internal/messages.js";
import { MarkdownTable } from "./markdown-table.js";

const parts = createParts(markdownViewPrimitive, { root: "div" });
const Root = withMessages(parts.Root);
const math = createParts(markdownMathPrimitive, { root: "span" });
const details = createParts(markdownDetailsPrimitive, {
  root: "div",
  trigger: "button",
  summary: "span",
  content: "div",
});

export type MarkdownLinkProps = MarkdownLink & { children: JSX.Element };
export type MarkdownImageProps = MarkdownImage;
export type MarkdownInlineCodeProps = MarkdownInlineCode;
export type MarkdownCodeProps = MarkdownCode;
export type MarkdownHeadingProps = MarkdownHeading & { children: JSX.Element };
export type MarkdownListProps = MarkdownList & { children: JSX.Element };
/** Its children are the `thead` and `tbody`, for a `MarkdownTable`. */
export type MarkdownTableNodeProps = MarkdownTableNode & { children: JSX.Element };

/** What renders each kind of node instead of the default. */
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
  readonly highlight: Highlight | undefined;
  readonly streaming: boolean;
  readonly typeset: Typeset | undefined;
  readonly diagrams: Record<string, Diagram>;
  readonly components: MarkdownComponents;
  readonly codeLabel: string;
  readonly tableLabel: string;
};
type Parent = { children: MdNode[] };
type Align = Extract<MdNode, { type: "table" }>["align"];
type Of<T extends MdNode["type"]> = MdNode & { type: T };

// Nodes have no identity but their place in a parsed block, so they're keyed by place: a streamed token updates
// the text it lands in, and a node is built again only when its kind changes.
function Children(props: { node: Parent; context: Context }) {
  return (
    <For each={props.node.children} keyed={false}>
      {(child) => <Node node={child()} context={props.context} />}
    </For>
  );
}

function Row(props: { node: Parent; align: Align; header: boolean; context: Context }) {
  return (
    <tr>
      <For each={props.node.children} keyed={false}>
        {(cell, index) => (
          <Dynamic component={props.header ? "th" : "td"} data-align={props.align[index] ?? undefined}>
            {cell().type === "tableCell" ? (
              <Children node={cell() as Parent} context={props.context} />
            ) : null}
          </Dynamic>
        )}
      </For>
    </tr>
  );
}

function kindOf(node: MdNode): string {
  switch (node.type) {
    case "link":
    case "image":
      return `${node.type}:${node.url === null}`;
    case "list":
      return `list:${node.ordered}`;
    case "listItem":
      return `listItem:${node.checked === undefined}`;
    default:
      return node.type;
  }
}

function Node(props: { node: MdNode; context: Context }) {
  const custom = createMemo(
    () =>
      props.context.components[props.node.type as keyof MarkdownComponents] as CustomComponent | undefined,
  );
  const kind = createMemo(() => (custom() ? props.node.type : kindOf(props.node)));
  // Tracks the kind and its component alone: a node that changes either is built again, else it updates in place.
  const element = createMemo(() => {
    const current = kind();
    const component = custom();
    return untrack(() => (component ? customView(component, props) : view(current, props)));
  });
  return <>{element()}</>;
}

type CustomComponent = Component<{ children?: JSX.Element }>;

function customView(component: CustomComponent, props: { node: MdNode; context: Context }): JSX.Element {
  const data = createMemo((): object => {
    const { node, context } = props;
    switch (node.type) {
      case "link":
        return markdownLink(node);
      case "image":
        return markdownImage(node);
      case "code":
        return markdownCode(node, context);
      case "heading":
        return markdownHeading(node);
      case "list":
        return markdownList(node);
      case "table":
        return markdownTable(node, context.tableLabel);
      default:
        return markdownInlineCode(node as Of<"inlineCode">);
    }
  });
  switch (props.node.type) {
    case "link":
    case "heading":
    case "list":
      return (
        <Dynamic component={component} {...data()}>
          <Children node={props.node as Parent} context={props.context} />
        </Dynamic>
      );
    case "table":
      return (
        <Dynamic component={component} {...data()}>
          <TableRows node={() => props.node as Of<"table">} context={props.context} />
        </Dynamic>
      );
    default:
      return <Dynamic component={component} {...data()} />;
  }
}

function TableRows(props: { node: () => Of<"table">; context: Context }) {
  return (
    <>
      <thead>
        {props.node().children[0] && (
          <Row
            node={props.node().children[0] as Parent}
            align={props.node().align}
            header
            context={props.context}
          />
        )}
      </thead>
      <tbody>
        <For each={props.node().children.slice(1)} keyed={false}>
          {(row) => (
            <Row node={row() as Parent} align={props.node().align} header={false} context={props.context} />
          )}
        </For>
      </tbody>
    </>
  );
}

function view(kind: string, props: { node: MdNode; context: Context }): JSX.Element {
  const node = <T extends MdNode["type"]>() => props.node as Of<T>;
  const children = () => <Children node={props.node as Parent} context={props.context} />;
  switch (kind) {
    case "text":
      return <>{node<"text">().value}</>;
    case "paragraph":
      return <p>{children()}</p>;
    case "heading":
      return <Dynamic component={`h${node<"heading">().depth}`}>{children()}</Dynamic>;
    case "emphasis":
      return <em>{children()}</em>;
    case "strong":
      return <strong>{children()}</strong>;
    case "delete":
      return <del>{children()}</del>;
    case "blockquote":
      return <blockquote>{children()}</blockquote>;
    case "inlineCode":
      return <code>{node<"inlineCode">().value}</code>;
    case "code": {
      const code = createMemo(() => markdownCode(node<"code">(), props.context));
      return (
        <CodeBlock
          aria-label={props.context.codeLabel}
          code={code().code}
          language={code().language}
          highlight={code().highlight}
          streaming={code().streaming}
          diagram={code().diagram}
        />
      );
    }
    case "math":
      return (
        <math.Root
          tex={node<"math">().value}
          display={node<"math">().display}
          typeset={props.context.typeset}
        />
      );
    case "link:true":
      return <span>{children()}</span>;
    case "link:false":
      return <a href={node<"link">().url ?? undefined}>{children()}</a>;
    case "image:true":
      return <span>{node<"image">().alt}</span>;
    case "image:false":
      return <img src={node<"image">().url ?? undefined} alt={node<"image">().alt} />;
    case "details":
      return (
        <details.Root defaultOpen={node<"details">().open}>
          <details.Trigger>
            <details.Summary>
              <Children node={{ children: node<"details">().summary }} context={props.context} />
            </details.Summary>
          </details.Trigger>
          <details.Content>
            <div>
              <Blocks blocks={node<"details">().blocks} context={props.context} />
            </div>
          </details.Content>
        </details.Root>
      );
    case "list:true":
      return <ol start={node<"list">().start}>{children()}</ol>;
    case "list:false":
      return <ul>{children()}</ul>;
    case "listItem:true":
      return <li>{children()}</li>;
    case "listItem:false":
      return (
        <li data-task="">
          <input type="checkbox" checked={node<"listItem">().checked} disabled readonly />
          {children()}
        </li>
      );
    case "table":
      return (
        <MarkdownTable
          aria-label={props.context.tableLabel}
          markdown={node<"table">().markdown}
          style={{ "--kind-markdown-table-columns": node<"table">().align.length }}
        >
          <TableRows node={node<"table">} context={props.context} />
        </MarkdownTable>
      );
    case "thematicBreak":
      return <hr />;
    case "break":
      return <br />;
    default:
      return null;
  }
}

// Created with `createElement` rather than cloned from a template: Chromium never updates the direction of a
// `dir="auto"` element cloned from `<template>` content when the text inside it changes, so a streamed block
// would keep the direction of its first characters.
function Block(props: { block: MarkdownBlock; context: Context }) {
  return (
    <Dynamic component="div" data-block-key={props.block.key} dir="auto">
      <Children node={props.block.node as Parent} context={props.context} />
    </Dynamic>
  );
}

// Keyed by place, not `block.key`, which changes with the streaming tail's text, so the tail updates in place.
function Blocks(props: { blocks: MarkdownBlock[]; context: Context }) {
  return (
    <For each={props.blocks} keyed={false}>
      {(block) => (
        <Block
          block={block()}
          context={merge(props.context, {
            get streaming() {
              return props.context.streaming && !block().final;
            },
          })}
        />
      )}
    </For>
  );
}

export type MarkdownProps = Omit<ComponentProps<typeof parts.Root>, "children" | "components"> & {
  components?: MarkdownComponents;
};

/**
 * Renders `source` as it streams in, with code blocks, tables and details, math and diagrams through `extensions`,
 * and your own links, images and code through `components`.
 */
export function Markdown(props: MarkdownProps) {
  return (
    <Root {...props}>
      {(state) => (
        <Blocks
          blocks={state.blocks}
          context={{
            get highlight() {
              return state.highlight;
            },
            get streaming() {
              return state.streaming;
            },
            get typeset() {
              return state.typeset;
            },
            get diagrams() {
              return state.diagrams;
            },
            get components() {
              return state.components as MarkdownComponents;
            },
            get codeLabel() {
              return state.codeLabel;
            },
            get tableLabel() {
              return state.tableLabel;
            },
          }}
        />
      )}
    </Root>
  );
}
