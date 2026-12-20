<!-- A Confirmation for the request the view is waiting on, then what was decided. Pass children to render it yourself. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { Confirmation } from "../confirmation/index.js";
  import { parts } from "./parts.js";

  let { children: content, ...props }: ComponentProps<typeof parts.Approval> = $props();
</script>

<parts.Approval {...props}
  >{#snippet children(state)}{#if content}{@render content(state)}{:else}<Confirmation
        approval={state.approval}
        label={state.label}
        approveLabel={state.approveLabel}
        onApprove={state.onApprove}
        onDeny={state.onDeny}
    />{/if}{/snippet}</parts.Approval>
