<!--
  Where the request stands, like "Approved", with the denial's reason and who decided and when, unless you pass
  children.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import ConfirmationByline from "./ConfirmationByline.svelte";
  import { parts } from "./parts.js";
  import WithCode from "./WithCode.svelte";

  let { children: content, ...props }: ComponentProps<typeof parts.Outcome> = $props();
</script>

<parts.Outcome {...props}
  >{#snippet children(state)}{#if content}{@render content(state)}{:else}<parts.OutcomeIcon
      /><span data-confirmation-label=""><WithCode text={state.label} /></span
      >{" "}{#if state.reason}<span data-confirmation-reason="">{state.reason}</span>{/if}<ConfirmationByline />{/if}{/snippet}</parts.Outcome>
