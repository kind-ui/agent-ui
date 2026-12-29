import type { Source } from "@kind-ui/agent-ui";
import { defineConfirmation } from "../../../../src/web/confirmation.js";
import { defineGuardrailNotice } from "../../../../src/web/guardrail-notice.js";
import { defineNotice } from "../../../../src/web/notice.js";
import { defineQuestion } from "../../../../src/web/question.js";
import { defineSources } from "../../../../src/web/sources.js";
import { defineSubagent } from "../../../../src/web/subagent.js";
import { defineTool, registerToolInput, registerToolResult } from "../../../../src/web/tool.js";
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

const element = (tag: string, id: string, fields: Record<string, unknown>, attributes: string[] = []) => {
  const el = document.createElement(tag);
  el.id = id;
  for (const name of attributes) el.setAttribute(name, "");
  Object.assign(el, fields);
  return el;
};

const history = (root: HTMLElement) => {
  defineConfirmation();
  defineQuestion();
  defineNotice();
  defineGuardrailNotice();
  defineSubagent();
  defineSources();
  defineTool();
  registerToolResult("web_search", (result, current) => {
    const sources = (current ?? document.createElement("kind-sources")) as HTMLElement & {
      sources?: Source[];
      defaultOpen?: boolean;
    };
    sources.defaultOpen = true;
    sources.sources = result.value as Source[];
    return sources;
  });
  registerToolInput("web_search", (input, current) => {
    const query = current ?? document.createElement("p");
    query.setAttribute("data-search-query", "");
    query.textContent = searchedFor(input);
    return query;
  });
  registerToolInput("file-change", false);
  registerToolInput("run_sql", (input, current) => {
    const code = (current ?? document.createElement("kind-code-block")) as HTMLElement & {
      code?: string;
      language?: string;
    };
    code.setAttribute("headerless", "");
    code.ariaLabel = "Query";
    code.language = "sql";
    code.code = (input.value as { sql: string }).sql;
    return code;
  });
  Object.assign(window, { kindHost: host });
  const page = document.createElement("div");
  page.className = "flex w-full max-w-[36rem] flex-col gap-4 p-6";
  const steps = element(
    "kind-question",
    "steps",
    {
      label: "Deploy steps",
      questions: stepQuestions,
      stepByStep: true,
      step: 0,
      defaultValue: { target: "staging" },
    },
    ["can-submit"],
  ) as HTMLElement & { step: number };
  steps.addEventListener("stepchange", (event) => {
    const { value, reason } = (event as CustomEvent<{ value: number; reason: string }>).detail;
    host.steps.push({ step: value, reason });
    steps.step = value;
  });
  const notice = element("kind-notice", "compact-notice", {
    variant: "warning",
    label: "Rate limited",
    compact: true,
  });
  notice.innerHTML = "<kind-notice-description>Retrying in a moment.</kind-notice-description>";
  const waiting = element(
    "kind-subagent",
    "waiting",
    { agentName: "Test runner", status: "running", attention: "Waiting for approval" },
    ["can-open"],
  );
  waiting.addEventListener("subagentopen", open);
  page.append(
    element(
      "kind-confirmation",
      "decided",
      { label: "Run the migration?", approval: decided, readOnly: true },
      ["can-approve"],
    ),
    element(
      "kind-confirmation",
      "ended",
      {
        label: "Delete the cache?",
        approval: pending,
        disabled: true,
        disabledReason: "This run has ended.",
      },
      ["can-approve", "can-deny"],
    ),
    element(
      "kind-confirmation",
      "options",
      {
        label: "Deploy the plan?",
        approval: pending,
        decisionOptions: planOptions,
      },
      ["can-decide"],
    ),
    element("kind-confirmation", "revised", {
      label: "Deploy the plan?",
      approval: revised,
      decisionOptions: planOptions,
      readOnly: true,
    }),
    element("kind-question", "answered", {
      label: "Deploy target",
      questions: answeredQuestions,
      submitted: { target: "staging" },
      answeredBy: "Alex",
      answeredAt: DECIDED_AT,
    }),
    element(
      "kind-question",
      "locked",
      {
        label: "Release target",
        questions: answeredQuestions,
        disabled: true,
        disabledReason: "Only the run's owner can answer.",
      },
      ["can-submit"],
    ),
    element("kind-question", "preview", { label: "Preview target", questions: answeredQuestions }, [
      "can-submit",
    ]),
    steps,
    notice,
    element("kind-guardrail-notice", "compact-guardrail", {
      label: "Blocked by policy",
      reason: "Shell needs approval here.",
      compact: true,
    }),
    element("kind-subagent", "linked", {
      agentName: "Code reviewer",
      status: "running",
      model: "GPT-5",
      progress: "Reading `auth.ts`",
      href: "https://example.com/threads/reviewer",
    }),
    waiting,
    element("kind-tool", "search", { call: webSearch, status: "complete", defaultOpen: true }),
    // A renderer that draws a Code Block itself, which the Tool must leave as drawn.
    element("kind-tool", "query", {
      call: {
        toolCallId: "query",
        name: "run_sql",
        title: "Run a query",
        dynamic: false,
        input: { state: "ready", value: { sql: "select 1" } },
      },
      status: "running",
      defaultOpen: true,
    }),
    element("kind-tool", "edit", {
      call: fileEdit,
      resultKind: "file-change",
      status: "complete",
      defaultOpen: true,
    }),
  );
  root.append(page);
  // The decision options' host, as `onDecision`'s promise: it never settles, so a choice stays sent.
  page.querySelector("#options")?.addEventListener("decision", (event) => {
    (event as CustomEvent<{ waitUntil(promise: Promise<unknown>): void }>).detail.waitUntil(
      new Promise(() => {}),
    );
  });
};

export const cases = { all: history };
