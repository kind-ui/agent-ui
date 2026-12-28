<script module lang="ts">
  export const variants = ["all"];
</script>

<script lang="ts">
  import type { Source } from "@kind-ui/agent-ui";
  import type { ToolInputView, ToolResult } from "@kind-ui/agent-ui/core";
  import { Confirmation } from "../../../../src/svelte/confirmation/index.js";
  import { GuardrailNotice } from "../../../../src/svelte/guardrail-notice/index.js";
  import { Notice } from "../../../../src/svelte/notice/index.js";
  import { Question } from "../../../../src/svelte/question/index.js";
  import { Sources } from "../../../../src/svelte/sources/index.js";
  import { Subagent } from "../../../../src/svelte/subagent/index.js";
  import { Tool, ToolResults } from "../../../../src/svelte/tool/index.js";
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

  const { host, open } = historyHost();
  let step = $state(0);
  const noop = () => {};

  expose({ kindHost: host });
</script>

{#snippet webResults({ value }: ToolResult)}<Sources sources={value as Source[]} defaultOpen />{/snippet}
{#snippet searchQuery(input: ToolInputView)}<p data-search-query="">{searchedFor(input)}</p>{/snippet}

<div class="flex w-full max-w-[36rem] flex-col gap-4 p-6">
  <Confirmation id="decided" label="Run the migration?" approval={decided} readOnly onApprove={noop} />
  <Confirmation
    id="ended"
    label="Delete the cache?"
    approval={pending}
    disabled
    disabledReason="This run has ended."
    onApprove={noop}
    onDeny={noop}
  />
  <Confirmation
    id="options"
    label="Deploy the plan?"
    approval={pending}
    decisionOptions={planOptions}
    onDecision={() => new Promise(() => {})}
  />
  <Confirmation
    id="revised"
    label="Deploy the plan?"
    approval={revised}
    decisionOptions={planOptions}
    readOnly
    onDecision={noop}
  />
  <Question
    id="answered"
    label="Deploy target"
    questions={answeredQuestions}
    submitted={{ target: "staging" }}
    answeredBy="Alex"
    answeredAt={DECIDED_AT}
  />
  <Question
    id="locked"
    label="Release target"
    questions={answeredQuestions}
    disabled
    disabledReason="Only the run's owner can answer."
    onSubmit={noop}
  />
  <Question id="preview" label="Preview target" questions={answeredQuestions} onSubmit={noop} />
  <Question
    id="steps"
    label="Deploy steps"
    questions={stepQuestions}
    stepByStep
    bind:step={
      () => step,
      () => {}
    }
    defaultValue={{ target: "staging" }}
    onStepChange={(next: number, details: { reason: string }) => {
      host.steps.push({ step: next, reason: details.reason });
      step = next;
    }}
    onSubmit={noop}
  />
  <Notice id="compact-notice" variant="warning" label="Rate limited" compact>Retrying in a moment.</Notice>
  <GuardrailNotice id="compact-guardrail" label="Blocked by policy" reason="Shell needs approval here." compact />
  <Subagent
    id="linked"
    agentName="Code reviewer"
    status="running"
    model="GPT-5"
    progress="Reading `auth.ts`"
    href="https://example.com/threads/reviewer"
  />
  <Subagent id="waiting" agentName="Test runner" status="running" attention="Waiting for approval" onOpen={open} />
  <ToolResults renderers={{ web_search: webResults }} inputs={{ web_search: searchQuery, "file-change": false }}>
    <Tool id="search" call={webSearch} status="complete" defaultOpen />
    <Tool id="edit" call={fileEdit} resultKind="file-change" status="complete" defaultOpen />
  </ToolResults>
</div>
