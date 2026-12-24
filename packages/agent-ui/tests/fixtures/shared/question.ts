import type { Answers, Question } from "@kind-ui/agent-ui";
import type { QuestionCallback } from "@kind-ui/agent-ui/core";

export const deployQuestions: Question[] = [
  {
    id: "env",
    prompt: "Where should it deploy?",
    kind: "single",
    required: true,
    options: [
      { value: "staging", label: "Staging", description: "Safe to break." },
      { value: "prod", label: "Production", description: "Every user sees it." },
    ],
  },
  {
    id: "checks",
    prompt: "Which checks should run first?",
    kind: "multiple",
    options: [
      { value: "unit", label: "Unit tests" },
      { value: "e2e", label: "End-to-end tests" },
    ],
  },
  { id: "notes", prompt: "Anything the reviewers should know?", kind: "text", placeholder: "Optional notes" },
];

export const steppedQuestions: Question[] = [
  ...deployQuestions,
  { id: "key", prompt: "Deployment key", kind: "secret", required: true, min: 8 },
];

export type Call = {
  action: "submit" | "skip" | "cancel";
  answers: Answers;
  source: string;
  resolve(): void;
  reject(): void;
};

export function questionHost() {
  const calls: Call[] = [];
  const host = { calls, permit: false };
  const answer =
    (action: Call["action"]): QuestionCallback =>
    (answers, details) =>
      new Promise<void>((resolve, reject) =>
        calls.push({ action, answers, source: details.source, resolve, reject }),
      );
  return { host, submit: answer("submit"), skip: answer("skip"), cancel: answer("cancel") };
}

/** One question of every typed kind, as an MCP elicitation form and a key request would ask them. */
export const typedQuestions: Question[] = [
  {
    id: "email",
    prompt: "Email",
    kind: "text",
    format: "email",
    required: true,
    description: "Where the report goes.",
  },
  { id: "site", prompt: "Website", kind: "text", format: "uri", placeholder: "https://example.com" },
  { id: "start", prompt: "Start date", kind: "text", format: "date" },
  { id: "seats", prompt: "Seats", kind: "number", integer: true, min: 1, max: 50, required: true },
  { id: "budget", prompt: "Budget", kind: "number", min: 0 },
  { id: "notify", prompt: "Email me when it's done", kind: "boolean" },
  {
    id: "regions",
    prompt: "Regions",
    kind: "multiple",
    max: 2,
    options: [
      { value: "us", label: "United States" },
      { value: "eu", label: "Europe" },
      { value: "ap", label: "Asia Pacific" },
    ],
  },
  { id: "key", prompt: "API key", kind: "secret", required: true, min: 8, placeholder: "sk-…" },
];
