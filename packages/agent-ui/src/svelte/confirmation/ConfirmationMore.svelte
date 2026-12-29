<script lang="ts">
  import type { ConfirmationOverflowState } from "@kind-ui/agent-ui/core";
  import ConfirmationMoreMenu from "./ConfirmationMoreMenu.svelte";
  import { parts } from "./parts.js";
</script>

<parts.More>
  {#snippet children(state: ConfirmationOverflowState)}
    <ConfirmationMoreMenu options={state.options} disabled={state.disabled} onSelect={state.onSelect} />
  {/snippet}
</parts.More>
