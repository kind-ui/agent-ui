<!--
  Shown while there's `speech`: a toolbar button that reads the message out loud, then stops it, named "Read aloud" or
  "Stop reading" unless you pass children.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { KindToolbarButton } from "../internal/toolbar/index.js";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.ReadAloud> = $props();
</script>

{#snippet button({ label }: { label: string })}<KindToolbarButton aria-label={label} />{/snippet}

<parts.ReadAloud {...props} children={children ?? button} />
