<script setup lang="ts">
import type { Approval } from "@kind-ui/agent-ui";
import type { ConfirmationOptionDecision } from "@kind-ui/agent-ui/core";
import { ref } from "vue";
import {
  Confirmation,
  ConfirmationBody,
  ConfirmationChoices,
  ConfirmationMore,
  ConfirmationOption,
  ConfirmationOutcome,
  ConfirmationTitle,
} from "@/components/ui/vue/confirmation";

const decisionOptions = [
  { id: "skip", label: "Not now" },
  { id: "once", label: "Allow once" },
  { id: "session", label: "Allow for this session" },
  { id: "project", label: "Allow for this project" },
  { id: "always", label: "Always allow" },
  { id: "never", label: "Never allow" },
];
const approval = ref<Approval>({ approvalId: "sync", generation: 1, state: "requested" });
const onDecision = ({ optionId }: ConfirmationOptionDecision) => {
  approval.value = {
    ...approval.value,
    state: "responded",
    decision: { approved: optionId !== "skip", optionId },
  };
};
</script>

<template>
  <div class="max-w-80">
    <Confirmation
      label="Sync account preferences?"
      :approval="approval"
      :decision-options="decisionOptions"
      :max-visible-options="3"
      :on-decision="onDecision"
    >
      <ConfirmationTitle />
      <ConfirmationBody>Choose how long the sync permission should apply.</ConfirmationBody>
      <ConfirmationChoices>
        <template #default="{ state }">
          <ConfirmationOption v-for="option in state.decisionOptions" :key="option.id" :value="option.id" />
          <ConfirmationMore />
        </template>
      </ConfirmationChoices>
      <ConfirmationOutcome />
    </Confirmation>
  </div>
</template>
