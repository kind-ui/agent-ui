<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import WithCode from "./WithCode.svelte";

  let { children: content, ...props }: ComponentProps<typeof parts.Option> = $props();
</script>

<parts.Option {...props}
  >{#snippet children(state)}{#if content}{@render content(state)}{:else}<span
        data-kind-pending-mark=""
        data-status-mark=""
        data-status="running"
        aria-hidden="true"
      ></span><WithCode text={state.label} />{/if}{/snippet}</parts.Option>
