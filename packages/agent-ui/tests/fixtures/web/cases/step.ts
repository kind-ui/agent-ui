import { defineMarkdown } from "../../../../src/web/markdown.js";
import { defineStep, defineStepList } from "../../../../src/web/step.js";
import { disclosure } from "../../shared/disclosure.js";
import { answer } from "../../shared/markdown.js";

const rows = [
  {
    id: "plan",
    title: "Plan the answer",
    status: "complete",
    meta: "2s",
    body: "Split the question into three lookups.",
  },
  {
    id: "search",
    title: "Search the web",
    status: "running",
    meta: "3s",
    duration: 3,
    body: "Querying three sources for recent releases.",
  },
  { id: "approve", title: "Run deploy script", status: "awaiting-input", body: "Waiting for approval." },
  { id: "fetch", title: "Fetch changelog", status: "error", meta: "1s", body: "Request failed with 503." },
  { id: "draft", title: "Draft the summary", status: "pending", body: "Collapsed text: kumquat." },
  { id: "old", title: "Old attempt", status: "cancelled", body: "Stopped by the user." },
];

const step = (row: (typeof rows)[number]) => `
  <kind-step id="step-${row.id}" status="${row.status}" kind="tool"${row.duration ? ` duration-seconds="${row.duration}"` : ""}>
    <kind-step-list-item value="${row.id}">
      <kind-step-trigger><button>
        <kind-step-icon></kind-step-icon>
        <kind-step-title>${row.title}</kind-step-title>
        ${row.meta ? `<kind-step-meta>${row.meta}</kind-step-meta>` : ""}
      </button></kind-step-trigger>
    </kind-step-list-item>
    <kind-step-content><p>${row.body}</p></kind-step-content>
    <kind-step-children></kind-step-children>
  </kind-step>`;

const single = (root: HTMLElement, motion: string, title: string, lazy = false) => {
  defineStep();
  root.innerHTML = `
    <kind-step motion="${motion}"${lazy ? " lazy" : ""}>
      <kind-step-trigger><button><kind-step-icon></kind-step-icon><kind-step-title>${title}</kind-step-title></button></kind-step-trigger>
      <kind-step-content>${lazy ? '<template><input aria-label="Note"></template>' : "<p>Step details.</p>"}</kind-step-content>
    </kind-step>`;
  Object.assign(window, {
    kindStep: {
      setStatus: (status: string) => root.querySelector("kind-step")?.setAttribute("status", status),
    },
  });
};

const stepOf = (title: string, content: string) => `
  <kind-step status="complete">
    <kind-step-trigger><button><kind-step-icon></kind-step-icon><kind-step-title>${title}</kind-step-title></button></kind-step-trigger>
    <kind-step-content>${content}</kind-step-content>
  </kind-step>`;

export const cases = {
  disclosure: (root: HTMLElement, params: URLSearchParams) => {
    defineStep();
    defineMarkdown();
    const { scope, motion } = disclosure(params);
    root.innerHTML = `<div data-disclosure-scope class="w-[36rem] max-w-full p-4">${stepOf(
      "Read the retry helper",
      `<kind-markdown></kind-markdown>${stepOf("Check the delays", "<p>Each delay doubles.</p>")}`,
    )}</div>`;
    if (scope) root.querySelector("[data-disclosure-scope]")?.setAttribute("data-kind-motion", scope);
    if (motion) root.querySelector("kind-step")?.setAttribute("motion", motion);
    root.querySelector("kind-markdown")?.setAttribute("source", answer);
  },
  list: (root: HTMLElement) => {
    defineStep();
    defineStepList();
    root.innerHTML = `<kind-step-list aria-label="Agent steps" class="w-96 p-4">${rows.map(step).join("")}</kind-step-list>`;
    Object.assign(window, {
      kindSteps: {
        setStatus: (id: string, status: string) =>
          root.querySelector(`#step-${id}`)?.setAttribute("status", status),
        remove: (id: string) => root.querySelector(`#step-${id}`)?.remove(),
      },
    });
  },
  reduced: (root: HTMLElement) => single(root, "reduced", "Reduced"),
  none: (root: HTMLElement) => single(root, "none", "Instant"),
  lazy: (root: HTMLElement) => single(root, "none", "Deferred details", true),
};
