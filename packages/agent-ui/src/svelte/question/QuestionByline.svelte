<!-- Who answered and when, from `answeredBy` and `answeredAt`, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children: content, ...props }: ComponentProps<typeof parts.Byline> = $props();
</script>

<parts.Byline {...props}
  >{#snippet children(state)}{#if content}{@render content(state)}{:else if state.at}<time datetime={state.at}
        >{state.text}</time
      >{:else}{state.text}{/if}{/snippet}</parts.Byline>
