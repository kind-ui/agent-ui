<!-- How to move a pinned thread from the keyboard, said with its row. Rendered only while rows can be moved. -->
<script lang="ts">
  import type { ThreadListInstructionsState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Instructions> = $props();
</script>

{#snippet fallback({ text }: ThreadListInstructionsState)}{text}{/snippet}

<parts.Instructions {...props} children={children ?? fallback} />
