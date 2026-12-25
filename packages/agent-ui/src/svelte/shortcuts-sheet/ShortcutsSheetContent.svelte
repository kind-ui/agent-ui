<!-- The sheet: its title, the shortcuts and Done, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import ShortcutsSheetClose from "./ShortcutsSheetClose.svelte";
  import ShortcutsSheetEmpty from "./ShortcutsSheetEmpty.svelte";
  import ShortcutsSheetList from "./ShortcutsSheetList.svelte";
  import ShortcutsSheetTitle from "./ShortcutsSheetTitle.svelte";

  type ContentProps = ComponentProps<typeof parts.Content>;

  let { children: content, render: own, ...props }: ContentProps = $props();
</script>

<parts.Content {...props}>
  <!-- A sheet sits in a full-screen viewport, which renders only while the content presents as one. -->
  {#snippet render(handed: Parameters<NonNullable<ContentProps["render"]>>[0])}
    {#if handed.state.presentation === "sheet"}
      <parts.Viewport>{@render element(handed)}</parts.Viewport>
    {:else}
      {@render element(handed)}
    {/if}
  {/snippet}
  {#snippet children(state: Parameters<NonNullable<ContentProps["children"]>>[0])}
    {#if content}{@render content(state)}{:else}<ShortcutsSheetTitle
      /><ShortcutsSheetList
      /><ShortcutsSheetEmpty
      /><ShortcutsSheetClose />{/if}
  {/snippet}
</parts.Content>

{#snippet element(handed: Parameters<NonNullable<ContentProps["render"]>>[0])}
  {#if own}{@render own(handed)}{:else}<div {...handed.props}>{@render handed.children?.(handed.state)}</div>{/if}
{/snippet}
