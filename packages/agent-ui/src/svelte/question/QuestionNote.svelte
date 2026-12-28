<!-- The `disabledReason`, unless you pass children. Rendered in the actions row while `disabled`. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children: content, ...props }: ComponentProps<typeof parts.Note> = $props();
</script>

<parts.Note {...props}
  >{#snippet children(state)}{#if content}{@render content(state)}{:else}{state.label}{/if}{/snippet}</parts.Note>
