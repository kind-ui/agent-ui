import type { Approval, Question, Source, ToolCall } from "@kind-ui/agent-ui";
import type { ConfirmationDecisionOption, ToolFileChange } from "@kind-ui/agent-ui/core";

// Past agent work a thread renders again: every interactive item in its settled form, beside the live ones that
// can't be answered. Every layer's `history` case renders these.

export const DECIDED_AT = "2026-11-17T10:02:00Z";

export const decided: Approval = {
  approvalId: "decided",
  generation: 1,
  state: "responded",
  decision: { approved: true, by: "Alex", at: DECIDED_AT },
};

export const pending: Approval = { approvalId: "pending", generation: 1, state: "requested" };

export const revised: Approval = {
  approvalId: "revised",
  generation: 1,
  state: "responded",
  decision: {
    approved: false,
    optionId: "revise",
    reason: "Use the staging database",
    by: "Alex",
    at: DECIDED_AT,
  },
};

export const planOptions: ConfirmationDecisionOption[] = [
  { id: "run", label: "Run it" },
  { id: "revise", label: "Revise", reason: true },
];

const choice: Question = {
  id: "target",
  prompt: "Where should it deploy?",
  kind: "single",
  options: [
    { value: "staging", label: "Staging", preview: "deploy --env staging\n  replicas: 1" },
    { value: "production", label: "Production", preview: "deploy --env production\n  replicas: 3" },
  ],
};

export const answeredQuestions: Question[] = [choice];

export const stepQuestions: Question[] = [choice, { id: "notes", prompt: "Anything else?", kind: "text" }];

export const webResults: Source[] = [
  {
    id: "1",
    title: "Deploying with zero downtime",
    url: "https://example.com/deploy",
    snippet: "Roll out one replica at a time.",
  },
  { id: "2", title: "Staging environments", url: "https://example.com/staging" },
];

export const webSearch: ToolCall<{ query: string }, Source[]> = {
  toolCallId: "search",
  name: "web_search",
  title: "Search the web",
  dynamic: false,
  input: { state: "ready", value: { query: "zero downtime deploys" } },
  output: { state: "available", value: webResults },
};

/** A file edit whose input is the host's wire item: drawn as file changes, with its input left out. */
export const fileEdit: ToolCall<Record<string, string>, ToolFileChange[]> = {
  toolCallId: "edit",
  name: "apply_edit",
  title: "Edit files",
  dynamic: false,
  input: { state: "ready", value: { id: "item_42", threadId: "thread_7", runId: "run_3", nodeId: "node_9" } },
  output: {
    state: "available",
    value: [
      {
        path: "src/auth.ts",
        diff: "@@ -1,2 +1,3 @@\n-const ttl = 60;\n+const ttl = 300;\n+const skew = 5;\n export { ttl };",
      },
      { path: "src/session.ts", added: 4, removed: 2 },
    ],
  },
};

/** The words an input renderer draws for a web search. */
export const searchedFor = (input: { value: unknown }) =>
  `Searched for \u201c${(input.value as { query?: string } | undefined)?.query ?? ""}\u201d`;

/** What the host heard: each Open press and each step change. */
export const historyHost = () => {
  const host = { opened: 0, steps: [] as { step: number; reason: string }[] };
  return {
    host,
    open: () => {
      host.opened += 1;
    },
  };
};
