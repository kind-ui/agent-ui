<script lang="ts">
  import type { Approval } from "@kind-ui/agent-ui";
  import type { ConfirmationOptionDecision } from "@kind-ui/agent-ui/core";
  import {
    Confirmation,
    ConfirmationBody,
    ConfirmationChoices,
    ConfirmationMore,
    ConfirmationOption,
    ConfirmationOutcome,
    ConfirmationTitle,
  } from "@/components/ui/svelte/confirmation/index.js";

  const decisionOptions = [
    { id: "skip", label: "Not now" },
    { id: "once", label: "Allow once" },
    { id: "session", label: "Allow for this session" },
    { id: "project", label: "Allow for this project" },
    { id: "always", label: "Always allow" },
    { id: "never", label: "Never allow" },
  ];

  let approval: Approval = $state.raw({ approvalId: "sync", generation: 1, state: "requested" });
  const onDecision = ({ optionId }: ConfirmationOptionDecision) => {
    approval = {
      ...approval,
      state: "responded",
      decision: { approved: optionId !== "skip", optionId },
    };
  };
</script>

<div class="max-w-80">
  <Confirmation
    label="Sync account preferences?"
    {approval}
    {decisionOptions}
    maxVisibleOptions={3}
    {onDecision}
  >
    <ConfirmationTitle />
    <ConfirmationBody>Choose how long the sync permission should apply.</ConfirmationBody>
    <ConfirmationChoices>
      {#snippet children(state)}
        {#each state.decisionOptions as option (option.id)}
          <ConfirmationOption value={option.id} />
        {/each}
        <ConfirmationMore />
      {/snippet}
    </ConfirmationChoices>
    <ConfirmationOutcome />
  </Confirmation>
</div>
