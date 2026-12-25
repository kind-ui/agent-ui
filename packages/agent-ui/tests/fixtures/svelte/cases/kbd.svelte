<script module lang="ts">
  export const variants = ["all"];
</script>

<script lang="ts">
  import { Kbd } from "../../../../src/svelte/kbd/index.js";

  let {}: { variant: string; params: URLSearchParams } = $props();
</script>

<p class="p-6">
  Press <Kbd id="search" keys="mod+k" /> to search, <Kbd id="help" keys="?" /> for help, or
  <Kbd id="written">{#snippet children()}Esc{/snippet}</Kbd> to close.
</p>
