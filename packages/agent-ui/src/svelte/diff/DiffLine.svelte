<!-- A line: its numbers, its sign and its code, unless you pass children. -->
<script lang="ts">
  import type { DiffLineView } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import DiffCode from "./DiffCode.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Line> = $props();
</script>

<!-- A side of a pair shows its own number, and draws its sign in its code. -->
{#snippet fallback({ side }: { side: DiffLineView["side"] })}{#if side !== "new"}<parts.OldNumber />{/if}{#if side !== "old"}<parts.NewNumber
    />{/if}{#if !side}<parts.Sign />{/if}<DiffCode />{/snippet}

<parts.Line {...props} children={children ?? fallback} />
