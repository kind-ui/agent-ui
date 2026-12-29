<!--
  One parsed block. Nodes have no identity but their place in it, so they're drawn by index. A final block is the
  same object on every append, so Svelte never draws it again.
-->
<script lang="ts">
  import {
    type MarkdownBlock as Block,
    type Diagram,
    type Highlight,
    type MdNode,
    markdownCode,
    markdownHeading,
    markdownImage,
    markdownInlineCode,
    markdownLink,
    markdownList,
    markdownTable,
    type Typeset,
  } from "@kind-ui/agent-ui/core";
  import { CodeBlock } from "../code-block/index.js";
  import { MarkdownTable } from "../markdown-table/index.js";
  import type { MarkdownComponents } from "./index.js";
  import MarkdownBlock from "./MarkdownBlock.svelte";
  import { details, math } from "./parts.js";

  type Row = { children: MdNode[] };
  type Align = Extract<MdNode, { type: "table" }>["align"];

  let {
    block,
    highlight,
    streaming,
    typeset,
    diagrams,
    components,
    codeLabel,
    tableLabel,
  }: {
    block: Block;
    highlight: Highlight | undefined;
    streaming: boolean;
    typeset: Typeset | undefined;
    diagrams: Record<string, Diagram>;
    components: MarkdownComponents;
    codeLabel: string;
    tableLabel: string;
  } = $props();

  const rows = (node: { children: MdNode[] }) => node.children as Row[];
</script>

{#snippet nodes(list: MdNode[], highlight: Highlight | undefined, streaming: boolean)}
  {#each list as node}{@render one(node, highlight, streaming)}{/each}
{/snippet}

{#snippet row(cells: MdNode[], align: Align, head: boolean)}
  <tr
    >{#each cells as cell, index}{#if head}<th data-align={align[index] ?? undefined}
          >{#if cell.type === "tableCell"}{@render nodes(cell.children, undefined, false)}{/if}</th
        >{:else}<td data-align={align[index] ?? undefined}
          >{#if cell.type === "tableCell"}{@render nodes(cell.children, undefined, false)}{/if}</td
        >{/if}{/each}</tr
  >
{/snippet}

{#snippet table(node: Extract<MdNode, { type: "table" }>)}
<thead
    >{#each rows(node).slice(0, 1) as headRow}{@render row(headRow.children, node.align, true)}{/each}</thead
  ><tbody>{#each rows(node).slice(1) as bodyRow}{@render row(bodyRow.children, node.align, false)}{/each}</tbody>
{/snippet}

{#snippet one(node: MdNode, highlight: Highlight | undefined, streaming: boolean)}
  {#if node.type === "text"}{node.value}{:else if node.type === "paragraph"}<p
      >{@render nodes(node.children, highlight, streaming)}</p
    >{:else if node.type === "heading"}{#if components.heading}<components.heading {...markdownHeading(node)}
        >{@render nodes(node.children, highlight, streaming)}</components.heading
      >{:else}<svelte:element this={`h${node.depth}`}
        >{@render nodes(node.children, highlight, streaming)}</svelte:element
      >{/if}{:else if node.type === "emphasis"}<em>{@render nodes(node.children, highlight, streaming)}</em
    >{:else if node.type === "strong"}<strong>{@render nodes(node.children, highlight, streaming)}</strong
    >{:else if node.type === "delete"}<del>{@render nodes(node.children, highlight, streaming)}</del
    >{:else if node.type === "blockquote"}<blockquote
      >{@render nodes(node.children, highlight, streaming)}</blockquote
    >{:else if node.type === "inlineCode"}{#if components.inlineCode}<components.inlineCode
        {...markdownInlineCode(node)}
      />{:else}<code>{node.value}</code>{/if}{:else if node.type === "code"}{const { meta, ...code } = $derived(markdownCode(
      node,
      { highlight, streaming, diagrams },
    ))}{#if components.code}<components.code {...code} {meta} />{:else}<CodeBlock
        aria-label={codeLabel}
        {...code}
      />{/if}{:else if node.type === "math"}<math.Root
      tex={node.value}
      display={node.display}
      {typeset}
    />{:else if node.type === "link"}{#if components.link}<components.link
        {...markdownLink(node)}
        >{@render nodes(node.children, highlight, streaming)}</components.link
      >{:else if node.url === null}<span
        >{@render nodes(node.children, highlight, streaming)}</span
      >{:else}<a href={node.url}>{@render nodes(node.children, highlight, streaming)}</a
      >{/if}{:else if node.type === "image"}{#if components.image}<components.image
        {...markdownImage(node)}
      />{:else if node.url === null}<span>{node.alt}</span>{:else}<img
        src={node.url}
        alt={node.alt}
      />{/if}{:else if node.type === "details"}<details.Root
      defaultOpen={node.open}
      ><details.Trigger
        ><details.Summary>{@render nodes(node.summary, highlight, streaming)}</details.Summary></details.Trigger
      ><details.Content><div
          >{#each node.blocks as inner}<MarkdownBlock
              block={inner}
              {highlight}
              streaming={streaming && !inner.final}
              {typeset}
              {diagrams}
              {components}
              {codeLabel}
              {tableLabel}
            />{/each}</div
        ></details.Content
      ></details.Root
    >{:else if node.type === "list"}{#if components.list}<components.list {...markdownList(node)}
        >{@render nodes(node.children, highlight, streaming)}</components.list
      >{:else if node.ordered}<ol start={node.start}
        >{@render nodes(node.children, highlight, streaming)}</ol
      >{:else}<ul>{@render nodes(node.children, highlight, streaming)}</ul>{/if}{:else if node.type === "listItem"}<li
      data-task={node.checked === undefined ? undefined : ""}
      >{#if node.checked !== undefined}<input
          type="checkbox"
          checked={node.checked}
          disabled
          readonly
        />{/if}{@render nodes(node.children, highlight, streaming)}</li
    >{:else if node.type === "table"}{#if components.table}<components.table
        {...markdownTable(node, tableLabel)}
        >{@render table(node)}</components.table
      >{:else}<MarkdownTable
        aria-label={tableLabel}
        markdown={node.markdown}
        style="--kind-markdown-table-columns: {node.align.length}"
        >{@render table(node)}</MarkdownTable
      >{/if}{:else if node.type === "thematicBreak"}<hr />{:else if node.type === "break"}<br />{/if}
{/snippet}

<!-- Svelte emits DIR as dir without rewriting it when the block key changes. -->
<div data-block-key={block.key} DIR="auto">{@render nodes((block.node as Row).children, highlight, streaming)}</div>
