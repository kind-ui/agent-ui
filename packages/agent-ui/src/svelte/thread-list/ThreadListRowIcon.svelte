<!--
  Before a thread's title while it has an `icon`: the image at that URL unless you pass children, a snippet of
  `{ value, icon }` that can turn a name into an icon, like a model's mark.
-->
<script lang="ts">
  import type { ThreadListRowIconState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.RowIcon> = $props();
</script>

{#snippet fallback({ icon }: ThreadListRowIconState)}<img src={icon} alt="" />{/snippet}

<parts.RowIcon {...props} children={children ?? fallback} />
