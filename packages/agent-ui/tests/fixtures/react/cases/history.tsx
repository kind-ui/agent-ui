import type { Source } from "@kind-ui/agent-ui";
import { useEffect, useState } from "react";
import { Confirmation } from "../../../../src/react/confirmation.js";
import { GuardrailNotice } from "../../../../src/react/guardrail-notice.js";
import { Notice } from "../../../../src/react/notice.js";
import { Question } from "../../../../src/react/question.js";
import { Sources } from "../../../../src/react/sources.js";
import { Subagent } from "../../../../src/react/subagent.js";
import {
  Tool,
  type ToolInputRenderer,
  type ToolResultRenderer,
  ToolResults,
} from "../../../../src/react/tool.js";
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

const renderers: Record<string, ToolResultRenderer> = {
  web_search: ({ value }) => <Sources sources={value as Source[]} defaultOpen />,
};

const inputs: Record<string, ToolInputRenderer | false> = {
  web_search: (input) => <p data-search-query="">{searchedFor(input)}</p>,
  "file-change": false,
};

function History() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    Object.assign(window, { kindHost: host });
  }, []);
  return (
    <div className="flex w-full max-w-[36rem] flex-col gap-4 p-6">
      <Confirmation
        id="decided"
        label="Run the migration?"
        approval={decided}
        readOnly
        onApprove={() => {}}
      />
      <Confirmation
        id="ended"
        label="Delete the cache?"
        approval={pending}
        disabled
        disabledReason="This run has ended."
        onApprove={() => {}}
        onDeny={() => {}}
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
        onDecision={() => {}}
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
        onSubmit={() => {}}
      />
      <Question id="preview" label="Preview target" questions={answeredQuestions} onSubmit={() => {}} />
      <Question
        id="steps"
        label="Deploy steps"
        questions={stepQuestions}
        stepByStep
        step={step}
        defaultValue={{ target: "staging" }}
        onStepChange={(next, details) => {
          host.steps.push({ step: next, reason: details.reason });
          setStep(next);
        }}
        onSubmit={() => {}}
      />
      <Notice id="compact-notice" variant="warning" label="Rate limited" compact>
        Retrying in a moment.
      </Notice>
      <GuardrailNotice
        id="compact-guardrail"
        label="Blocked by policy"
        reason="Shell needs approval here."
        compact
      />
      <Subagent
        id="linked"
        agentName="Code reviewer"
        status="running"
        model="GPT-5"
        progress="Reading `auth.ts`"
        href="https://example.com/threads/reviewer"
      />
      <Subagent
        id="waiting"
        agentName="Test runner"
        status="running"
        attention="Waiting for approval"
        onOpen={open}
      />
      <ToolResults renderers={renderers} inputs={inputs}>
        <Tool id="search" call={webSearch} status="complete" defaultOpen />
        <Tool id="edit" call={fileEdit} resultKind="file-change" status="complete" defaultOpen />
      </ToolResults>
    </div>
  );
}

export const cases = { all: () => <History /> };
