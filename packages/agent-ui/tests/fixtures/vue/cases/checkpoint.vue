<script lang="ts">
import type { AgentAction } from "@ui-sdk/vue/agent";
import { checkpointHost, RESTORE_CHOICES, SCOPED } from "../../shared/checkpoint.js";

export const variants = ["all", "reduced", "scoped", "choices"] as const;

const { host, restore, compare } = checkpointHost();

export const allow = (step: AgentAction) => !step.confirm || host.permit;
</script>

<script setup lang="ts">
import { onMounted, shallowRef } from "vue";
import { Checkpoint } from "../../../../src/vue/checkpoint.js";
import { expose } from "../../shared/expose.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const restored = shallowRef(false);
const restoring = shallowRef(false);
const choice = shallowRef("");
const restoreChoice = (id: string) => {
  choice.value = id;
  restoring.value = true;
};
const motion = props.variant === "reduced" ? "reduced" : undefined;
const scoped = props.variant === "scoped" ? { ...SCOPED, onCompare: compare } : {};

onMounted(() =>
  expose({
    kindHost: host,
    kindCheckpoint: {
      restore: (next: boolean) => {
        restored.value = next;
      },
    },
  }),
);
</script>

<template>
  <div class="flex w-[28rem] flex-col gap-4 p-6">
    <template v-if="variant === 'choices'">
      <Checkpoint
        id="checkpoint"
        :restore-choices="RESTORE_CHOICES"
        :restoring="restoring"
        :restored="restored"
        @restore="(id) => restoreChoice(id.toLowerCase())"
      />
      <p data-choice>{{ choice }}</p>
      <button type="button" data-finish @click="restored = true">Finish restore</button>
    </template>
    <template v-else>
    <p id="above">Above</p>
    <Checkpoint
      id="checkpoint"
      description="Before editing auth.ts"
      @restore="(details) => restore({ scope: details.scope, source: details.source })"
      :restored="restored"
      :motion="motion"
      v-bind="scoped"
    />
    <p id="below">Below</p>
    </template>
  </div>
</template>
