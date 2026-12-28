<script lang="ts">
export const variants = ["all"] as const;
</script>

<script setup lang="ts">
import type { Source } from "@kind-ui/agent-ui";
import { h, onMounted, ref } from "vue";
import { Confirmation } from "../../../../src/vue/confirmation.js";
import { GuardrailNotice } from "../../../../src/vue/guardrail-notice.js";
import { Notice } from "../../../../src/vue/notice.js";
import { Question } from "../../../../src/vue/question.js";
import { Sources } from "../../../../src/vue/sources.js";
import { Subagent } from "../../../../src/vue/subagent.js";
import {
  Tool,
  type ToolInputRenderer,
  type ToolResultRenderer,
  ToolResults,
} from "../../../../src/vue/tool.js";
import { expose } from "../../shared/expose.js";
import {
  answeredQuestions,
  DECIDED_AT,
  decided,
  fileEdit,
  historyHost,
  pending,
  planOptions,
  revised,
  searchedFor,
  stepQuestions,
  webSearch,
} from "../../shared/history.js";

defineProps<{ variant: string; params: URLSearchParams }>();

const { host, open } = historyHost();
const step = ref(0);
const noop = () => {};
const never = () => new Promise<void>(() => {});
const renderers: Record<string, ToolResultRenderer> = {
  web_search: ({ value }) => h(Sources, { sources: value as Source[], defaultOpen: true }),
};
const inputs: Record<string, ToolInputRenderer | false> = {
  web_search: (input) => h("p", { "data-search-query": "" }, searchedFor(input)),
  "file-change": false,
};
const stepped = (next: number, details: { reason: string }) => {
  host.steps.push({ step: next, reason: details.reason });
  step.value = next;
};

onMounted(() => expose({ kindHost: host }));
</script>

<template>
  <div class="flex w-full max-w-[36rem] flex-col gap-4 p-6">
    <Confirmation id="decided" label="Run the migration?" :approval="decided" read-only :on-approve="noop" />
    <Confirmation
      id="ended"
      label="Delete the cache?"
      :approval="pending"
      disabled
      disabled-reason="This run has ended."
      :on-approve="noop"
      :on-deny="noop"
    />
    <Confirmation
      id="options"
      label="Deploy the plan?"
      :approval="pending"
      :decision-options="planOptions"
      :on-decision="never"
    />
    <Confirmation
      id="revised"
      label="Deploy the plan?"
      :approval="revised"
      :decision-options="planOptions"
      read-only
      :on-decision="noop"
    />
    <Question
      id="answered"
      label="Deploy target"
      :questions="answeredQuestions"
      :submitted="{ target: 'staging' }"
      answered-by="Alex"
      :answered-at="DECIDED_AT"
    />
    <Question
      id="locked"
      label="Release target"
      :questions="answeredQuestions"
      disabled
      disabled-reason="Only the run's owner can answer."
      :on-submit="noop"
    />
    <Question id="preview" label="Preview target" :questions="answeredQuestions" :on-submit="noop" />
    <Question
      id="steps"
      label="Deploy steps"
      :questions="stepQuestions"
      step-by-step
      :step="step"
      :default-value="{ target: 'staging' }"
      :on-submit="noop"
      @step-change="stepped"
    />
    <Notice id="compact-notice" variant="warning" label="Rate limited" compact>Retrying in a moment.</Notice>
    <GuardrailNotice
      id="compact-guardrail"
      label="Blocked by policy"
      reason="Shell needs approval here."
      compact
    />
    <Subagent
      id="linked"
      agent-name="Code reviewer"
      status="running"
      model="GPT-5"
      progress="Reading `auth.ts`"
      href="https://example.com/threads/reviewer"
    />
    <Subagent
      id="waiting"
      agent-name="Test runner"
      status="running"
      attention="Waiting for approval"
      :on-open="open"
    />
    <ToolResults :renderers="renderers" :inputs="inputs">
      <Tool id="search" :call="webSearch" status="complete" default-open />
      <Tool id="edit" :call="fileEdit" result-kind="file-change" status="complete" default-open />
    </ToolResults>
  </div>
</template>
