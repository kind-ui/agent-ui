<!-- The controls shown while it reads: Pause and the speed, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import ReadAloudPause from "./ReadAloudPause.svelte";
  import ReadAloudSpeed from "./ReadAloudSpeed.svelte";

  let { children, ...props }: ComponentProps<typeof parts.Bar> = $props();
</script>

{#snippet controls()}<ReadAloudPause /><ReadAloudSpeed />{/snippet}

<parts.Bar {...props} children={children ?? controls} />
