<!-- Copies the `link`. "Copy link", then "Copied" for 2 s, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps, Snippet } from "svelte";
  import { parts } from "./parts.js";

  type Props = ComponentProps<typeof parts.Copy> & { children?: Snippet<[{ copied: boolean; label: string }]> };

  let { children: content, ...props }: Props = $props();
</script>

<parts.Copy {...props}>
  {#snippet children(state: { copied: boolean; label: string })}
    {#if content}{@render content(state)}{:else}{state.label}{/if}
  {/snippet}
</parts.Copy>
