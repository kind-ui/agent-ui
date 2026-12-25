<!--
  A Keyboard shortcuts button whose dialog lists the page's shortcuts: every one registered with UI SDK's
  `registerShortcut` with a `description`, grouped by `scope`, and the `items` you add. Any `children` replace the
  trigger and the dialog.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import ShortcutsSheetContent from "./ShortcutsSheetContent.svelte";
  import ShortcutsSheetTrigger from "./ShortcutsSheetTrigger.svelte";

  type RootProps = ComponentProps<typeof parts.Root>;

  let { open = $bindable(), children: content, ...props }: RootProps = $props();
</script>

<parts.Root bind:open {...props}>
  {#snippet children(state: Parameters<NonNullable<RootProps["children"]>>[0])}
    {#if content}{@render content(state)}{:else}<ShortcutsSheetTrigger /><parts.Backdrop /><ShortcutsSheetContent />{/if}
  {/snippet}
</parts.Root>
