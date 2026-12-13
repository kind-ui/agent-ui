<!-- An icon: an image URL, a `{ path }` such as a provider's mark, or a snippet such as an inline `svg`. -->
<script lang="ts">
  import type { Snippet } from "svelte";

  let { icon }: { icon: string | { path: string } | Snippet } = $props();
</script>

{#if typeof icon === "string"}<img src={icon} alt="" />{:else if "path" in icon}<svg
    viewBox="0 0 24 24"
    fill="currentColor"
    fill-rule="evenodd"
    aria-hidden="true"><path d={icon.path} /></svg
  >{:else}{@render icon()}{/if}
