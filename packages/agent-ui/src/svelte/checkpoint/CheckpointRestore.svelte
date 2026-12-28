<!--
  Restore and its dialog, unless you pass children: a snippet that gets the Alert Dialog's props. Rendered only
  while `onRestore` or `disabledReason` is set and the checkpoint isn't `restored`.
-->
<script lang="ts">
  import type { CheckpointDialogState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { KindAlertDialog, KindAlertDialogTrigger } from "../internal/alert-dialog/index.js";
  import { KindTooltip, KindTooltipContent, KindTooltipTrigger } from "../internal/tooltip/index.js";
  import CheckpointDialog from "./CheckpointDialog.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Restore> = $props();
</script>

{#snippet fallback({ controller, dismissible, disabled, disabledReason, title, point, description, note, initialFocus, busy }: CheckpointDialogState)}
  <KindAlertDialog {controller} {dismissible}>
    <KindTooltip type="label">
      <KindTooltipTrigger data-checkpoint-trigger="" data-kind-icon-button="" aria-description={disabledReason || undefined}>
        {#snippet render({ props })}<KindAlertDialogTrigger {...props} {disabled} focusableWhenDisabled />{/snippet}
      </KindTooltipTrigger
      ><KindTooltipContent>Restore checkpoint</KindTooltipContent>
    </KindTooltip
    ><CheckpointDialog {title} {point} {description} {note} {initialFocus} {busy} />
  </KindAlertDialog>
{/snippet}

<parts.Restore {...props} children={children ?? fallback} />
