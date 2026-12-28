<!-- A link to `href`, the subagent's own view. Reads "Open" unless you pass children. Rendered only with an `href`. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Link> = $props();
</script>

{#snippet fallback()}Open{/snippet}

<parts.Link {...props} children={children ?? fallback} />
