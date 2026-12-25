import type { Answers } from "@kind-ui/agent-ui";
import type { QuestionOptions } from "@kind-ui/agent-ui/core";
import type { AgentAction } from "@ui-sdk/web/agent";
import { defineQuestion } from "../../../../src/web/question.js";
import { deployQuestions, questionHost, steppedQuestions, typedQuestions } from "../../shared/question.js";

const { host, submit, skip, cancel } = questionHost();

export const allow = (step: AgentAction) => !step.confirm || host.permit;

const questions =
  ({ motion, stepByStep }: Pick<QuestionOptions, "motion" | "stepByStep"> = {}) =>
  (root: HTMLElement) => {
    defineQuestion();
    const page = document.createElement("div");
    page.className = "flex w-[28rem] max-w-full flex-col gap-4 p-6";
    const above = Object.assign(document.createElement("p"), { id: "above", textContent: "Above" });
    const below = Object.assign(document.createElement("p"), { id: "below", textContent: "Below" });
    const question = document.createElement("kind-question");
    question.id = "deploy";
    question.label = "Deploy questions";
    question.canSubmit = true;
    question.canSkip = true;
    question.questions = stepByStep ? steppedQuestions : deployQuestions;
    if (stepByStep) question.setAttribute("step-by-step", "");
    if (motion) question.motion = motion;
    question.addEventListener("questionsubmit", (event) =>
      event.detail.waitUntil(submit(event.detail.value, event.detail) as Promise<void>),
    );
    question.addEventListener("skip", (event) =>
      event.detail.waitUntil(skip(event.detail.value, event.detail) as Promise<void>),
    );
    page.append(above, question, below);
    root.append(page);
    Object.assign(window, {
      kindHost: host,
      kindQuestion: {
        record: (answers: Answers | undefined) => {
          question.submitted = answers;
        },
      },
    });
  };

const refused = (root: HTMLElement) => {
  defineQuestion();
  const question = document.createElement("kind-question");
  question.id = "deploy";
  question.label = "Deploy questions";
  question.canSubmit = true;
  question.questions = deployQuestions;
  question.defaultValue = { env: "staging" };
  let refusing = true;
  question.addEventListener("valuechange", (event) => {
    if (refusing) event.preventDefault();
  });
  question.addEventListener("questionsubmit", (event) =>
    event.detail.waitUntil(submit(event.detail.value, event.detail) as Promise<void>),
  );
  root.append(question);
  Object.assign(window, {
    kindHost: host,
    kindRefuse: (next: boolean) => {
      refusing = next;
    },
  });
};

const typed = (root: HTMLElement) => {
  defineQuestion();
  const page = document.createElement("div");
  page.className = "flex w-[28rem] max-w-full flex-col gap-4 p-6";
  const question = document.createElement("kind-question");
  question.id = "typed";
  question.label = "Report settings";
  question.description = "Reports server asks for these settings.";
  question.skipLabel = "Decline";
  question.canSubmit = true;
  question.canSkip = true;
  question.canCancel = true;
  question.questions = typedQuestions;
  for (const [type, call] of [
    ["questionsubmit", submit],
    ["skip", skip],
    ["questioncancel", cancel],
  ] as const)
    question.addEventListener(type, (event) =>
      event.detail.waitUntil(call(event.detail.value, event.detail) as Promise<void>),
    );
  page.append(question);
  root.append(page);
  Object.assign(window, {
    kindHost: host,
    kindQuestion: {
      record: (answers: Answers | undefined) => {
        question.submitted = answers;
      },
    },
  });
};

export const cases = {
  all: questions(),
  steps: questions({ stepByStep: true }),
  reduced: questions({ motion: "reduced" }),
  refused,
  typed,
};
