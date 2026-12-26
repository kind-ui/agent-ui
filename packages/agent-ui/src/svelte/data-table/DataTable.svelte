<!--
  Rows of typed values under sortable column headings, with a copy button. Numbers end-align in tabular figures,
  dates read in the locale and links open in a new tab. Rows streamed in render only themselves.
-->
<script lang="ts">
  import type { DataTableBodyState, DataTableCell, DataTableColumnView } from "@kind-ui/agent-ui/experimental/genui/data-table";
  import type { ComponentProps } from "svelte";
  import {
    KindScrollArea,
    KindScrollAreaContent,
    KindScrollAreaScrollbar,
    KindScrollAreaThumb,
    KindScrollAreaViewport,
  } from "../internal/scroll-area/index.js";
  import { parts } from "./parts.js";

  type Props = { [Key in keyof ComponentProps<typeof parts.Root> as Key extends "children" ? never : Key]: ComponentProps<typeof parts.Root>[Key] };

  let { sort = $bindable(), ...props }: Props = $props();
</script>

{#snippet sortLabel({ label }: { label: string })}{label}{/snippet}

{#snippet words(cell: DataTableCell)}{#if cell.href}<a
      href={cell.href}
      target="_blank"
      rel="noreferrer">{cell.text}</a
    >{:else if cell.datetime}<time datetime={cell.datetime}>{cell.text}</time>{:else}{cell.text}{/if}{/snippet}

{#snippet body({ rows, start }: DataTableBodyState)}{#each rows as row, offset (row.key)}<tr aria-rowindex={start === null ? undefined : start + offset + 2}
    >{#each row.cells as cell, index (cell.key)}{#if index === 0}<th
          scope="row"
          data-type={cell.type}
          data-align={cell.align}>{@render words(cell)}</th
        >{:else}<td data-type={cell.type} data-align={cell.align}>{@render words(cell)}</td>{/if}{/each}</tr
  >{/each}{/snippet}

{#snippet caption({ caption }: { caption: string })}{caption}{/snippet}

{#snippet table({ columns }: { columns: readonly DataTableColumnView[] })}<thead
    ><tr
      >{#each columns as column (column.key)}<parts.Column value={column.key}
          ><parts.Sort value={column.key} children={sortLabel} /></parts.Column
        >{/each}</tr
    ></thead
  ><parts.Body children={body} />{/snippet}

<parts.Root {...props} bind:sort>
  <parts.Caption children={caption} /><parts.Header>
    <parts.Copy />
  </parts.Header
  ><KindScrollArea>
    <KindScrollAreaViewport>
      <KindScrollAreaContent>
        <parts.Table children={table} />
      </KindScrollAreaContent>
    </KindScrollAreaViewport
    ><KindScrollAreaScrollbar orientation="horizontal">
      <KindScrollAreaThumb />
    </KindScrollAreaScrollbar>
  </KindScrollArea>
</parts.Root>
