<!-- The `body` as markdown, above the items, unless you pass children. Rendered only while the plan has one. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { Markdown } from "../markdown/index.js";
  import { parts } from "./parts.js";

  let { children: content, ...props }: ComponentProps<typeof parts.Body> = $props();
</script>

<parts.Body {...props}
  >{#snippet children(state)}{#if content}{@render content(state)}{:else}<Markdown
      source={state.body}
      streaming={state.streaming}
    />{/if}{/snippet}</parts.Body>
