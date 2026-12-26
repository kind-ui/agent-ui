<script lang="ts">
  import type { ComponentProps } from "svelte";
  import CodeBlockContent from "./CodeBlockContent.svelte";
  import { parts } from "./parts.js";

  let { streaming, ...props }: ComponentProps<typeof parts.Root> = $props();
</script>

<parts.Root {...props} {streaming}><CodeBlockContent {streaming} /></parts.Root>
