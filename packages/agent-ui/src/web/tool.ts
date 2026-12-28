import {
  codeSpans,
  type StepOpenChangeReason,
  stepDuration,
  type ToolApi,
  type ToolOptions,
  type ToolResult,
  type ToolRetryDetails,
  type ToolState,
  toolPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts, type UiActionDetail, wrappedButton, wrappedChild } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";
import { defineCodeBlock, type KindCodeBlockElement } from "./code-block.js";
import {
  APPROVAL_KINDS,
  type ApprovalAttributes,
  approvalOptions,
  defineConfirmation,
  type KindConfirmationElement,
  type KindConfirmationEvents,
  writeApproval,
} from "./confirmation.js";
import { defineMarkdown, type KindMarkdownElement } from "./markdown.js";

const BODY = `<kind-tool-input></kind-tool-input><kind-tool-output></kind-tool-output><kind-tool-error></kind-tool-error><kind-tool-retry><button></button></kind-tool-retry>`;
const defaultParts = (deferred: boolean) =>
  `<kind-tool-trigger><button><kind-tool-icon></kind-tool-icon><kind-tool-title></kind-tool-title><kind-tool-meta></kind-tool-meta></button></kind-tool-trigger><kind-tool-content>${deferred ? `<template>${BODY}</template>` : BODY}</kind-tool-content><kind-tool-approval></kind-tool-approval>`;
const INPUT_PARTS = `<div data-tool-heading>Input<span data-tool-badge data-kind-badge>Partial</span><kind-tool-input-copy><button></button></kind-tool-input-copy></div><kind-code-block headerless language="json"></kind-code-block>`;
const COMMAND_PARTS = `<kind-tool-command><pre></pre></kind-tool-command><kind-tool-command-toggle><button></button></kind-tool-command-toggle>`;
const OUTPUT_PARTS = `<div data-tool-heading>Output<span data-tool-badge data-kind-badge>Preliminary</span><kind-tool-output-copy><button></button></kind-tool-output-copy></div><kind-code-block headerless language="json"></kind-code-block><kind-markdown></kind-markdown>`;

// Parts this element wrote text into, and code blocks it wrote. A part someone wrote into keeps what they wrote, as
// React's children do. Kept across instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();

const fill = (part: Element | null, text: string) => {
  if (!part || !(owned.has(part) || !part.textContent)) return;
  owned.add(part);
  if (part.textContent !== text) part.textContent = text;
};

const titles = new WeakMap<Element, string>();

// The title, with its backticks as `code` elements.
const fillTitle = (part: Element | null, text: string) => {
  if (!part || !(owned.has(part) || !part.textContent)) return;
  owned.add(part);
  if (titles.get(part) === text) return;
  titles.set(part, text);
  part.replaceChildren(
    ...codeSpans(text).map((piece, index) => {
      if (!(index % 2)) return piece;
      const code = part.ownerDocument.createElement("code");
      code.textContent = piece;
      return code;
    }),
  );
};

const fillParts = (part: Element | null, html: string) => {
  if (part && !part.firstElementChild) {
    part.innerHTML = html;
    const code = part.querySelector(":scope > kind-code-block");
    if (code) owned.add(code);
  }
  return part;
};

// Names a code block this element wrote, after the tool, as React's default parts do.
const label = (code: KindCodeBlockElement | null | undefined, text: string) => {
  if (code && owned.has(code)) write(code, "ariaLabel", text);
};

const write = <Target extends object, Key extends keyof Target>(
  target: Target,
  key: Key,
  value: Target[Key],
) => {
  if (target[key] !== value) target[key] = value;
};

/** Draws a result of one kind. Gets the element it drew last time, to update in place or replace. */
export type ToolResultRenderer = (result: ToolResult, current: Element | undefined) => Element;

const resultRenderers = new Map<string, ToolResultRenderer>();
/** Every connected tool's draw, so a renderer registered or removed later reaches tools already on the page. */
const toolDraws = new Set<() => void>();

/**
 * Draws every Tool's output of `kind` (a Tool's `resultKind`, else its call's name) with `render`, in place of its
 * code block or Markdown, as React's `ToolResults` does. Returns a function that removes it.
 */
export function registerToolResult(kind: string, render: ToolResultRenderer): () => void {
  resultRenderers.set(kind, render);
  for (const draw of toolDraws) draw();
  return () => {
    if (resultRenderers.get(kind) !== render) return;
    resultRenderers.delete(kind);
    for (const draw of toolDraws) draw();
  };
}

const drawnResults = new WeakMap<
  Element,
  { result: ToolResult; render: ToolResultRenderer; element: Element }
>();

/** Draws the output's result through its kind's renderer, and says whether it did. */
const drawResult = (output: Element, result: ToolResult | undefined) => {
  const render = result && resultRenderers.get(result.kind);
  const drawn = drawnResults.get(output);
  if (!result || !render) {
    drawn?.element.remove();
    drawnResults.delete(output);
    return false;
  }
  if (
    drawn &&
    drawn.render === render &&
    drawn.result.kind === result.kind &&
    drawn.result.value === result.value &&
    drawn.result.preliminary === result.preliminary
  )
    return true;
  const element = render(result, drawn?.element);
  element.setAttribute("data-tool-result", "");
  if (element !== drawn?.element) {
    if (drawn) drawn.element.replaceWith(element);
    else output.append(element);
  }
  drawnResults.set(output, { result, render, element });
  return true;
};

const mounted = new WeakSet<Element>();

/**
 * `<kind-tool>` fills in its trigger and content when it has no children, and an empty `<kind-tool-input>` or
 * `<kind-tool-output>` with its heading, copy button and code block. Set `call` and `heading` as properties. It writes its title
 * and error into those parts while they're empty, and its values into the code blocks and Markdown view. While `call`
 * has an approval, an empty `<kind-tool-approval>` gets a `kind-confirmation`, which offers Deny with the `can-deny`
 * attribute, Always allow with `can-always-allow` and Approve with `can-approve`, which fire `deny`, `alwaysallow` and
 * `approve` on the tool, as Confirmation's do. The `can-retry` attribute shows Retry once the call failed, which fires
 * `retry`: call `event.detail.waitUntil(promise)` to keep it pending until the promise settles.
 */
export function defineTool(): void {
  if (customElements.get("kind-tool")) return;
  defineCodeBlock();
  defineConfirmation();
  defineMarkdown();
  createParts(toolPrimitive, {
    root: {
      tag: "kind-tool",
      kinds: { ...APPROVAL_KINDS, canRetry: "boolean" },
      // Without the attribute the callback is left out; with it, `@ui-sdk/web` fills it in with an event.
      options: (el) => {
        const tool = el as KindToolElement;
        return {
          ...approvalOptions(tool),
          ...(!tool.canRetry && { onRetry: undefined }),
          ...(mounted.has(el) && { lazy: false }),
        };
      },
      state: {
        open: {
          get: (api) => api.isOpen(),
          set: (api, open) => api.setOpen(!!open),
        },
      },
      api: ["isOpen", "setOpen", "expand", "collapse", "toggle"],
      render: (el, instance) => {
        const { contentMounted } = instance.get();
        const lazyContent = contentMounted !== undefined || mounted.has(el);
        if (!el.firstElementChild) el.innerHTML = defaultParts(contentMounted === false);
        const api = instance.api as ToolApi;
        const draw = () => {
          const state = instance.get() as ToolState;
          if (lazyContent && state.contentMounted !== false) {
            mounted.add(el);
            for (const template of el.querySelectorAll<HTMLTemplateElement>("kind-tool-content > template")) {
              if (template.closest("kind-tool") === el) template.replaceWith(template.content);
            }
          }
          const { highlight } = state;
          fillTitle(el.querySelector("kind-tool-title"), state.title);
          fill(el.querySelector("kind-tool-meta"), stepDuration(state.durationSeconds));
          // Filled only once there's an approval, so a tool without one holds no Confirmation.
          const approval =
            state.approval &&
            fillParts(
              el.querySelector("kind-tool-approval"),
              "<kind-confirmation></kind-confirmation>",
            )?.querySelector<KindConfirmationElement>(":scope > kind-confirmation");
          if (approval) writeApproval(approval, api.approvalState(state));
          fill(el.querySelector("kind-tool-error"), state.errorMessage);
          fill(el.querySelector("kind-tool-retry > button"), "Retry");
          const input = fillParts(el.querySelector("kind-tool-input"), INPUT_PARTS);
          const inputCode = input?.querySelector<KindCodeBlockElement>(":scope > kind-code-block");
          if (
            state.command &&
            inputCode &&
            owned.has(inputCode) &&
            !input?.querySelector("kind-tool-command")
          ) {
            inputCode.insertAdjacentHTML("beforebegin", COMMAND_PARTS);
          }
          fill(el.querySelector("kind-tool-command > pre"), state.command);
          fill(
            el.querySelector("kind-tool-command-toggle > button"),
            state.commandExpanded ? "Show less" : "Show more",
          );
          label(inputCode, state.inputLabel);
          if (inputCode) {
            write(inputCode, "code", state.input);
            write(inputCode, "streaming", state.inputStreaming);
            write(inputCode, "highlight", highlight);
          }
          const output = fillParts(el.querySelector("kind-tool-output"), OUTPUT_PARTS);
          const code = output?.querySelector<KindCodeBlockElement>(":scope > kind-code-block");
          // Only into the output this element filled in, as its code block and Markdown view are.
          const rendered = !!output && !!code && owned.has(code) && drawResult(output, state.result);
          label(code, state.outputLabel);
          if (code) {
            write(code, "hidden", rendered || state.output !== "code");
            if (state.output === "code") {
              write(code, "code", state.outputText);
              write(code, "streaming", state.outputPreliminary);
              write(code, "highlight", highlight);
            }
          }
          const markdown = output?.querySelector<KindMarkdownElement>(":scope > kind-markdown");
          if (markdown) {
            write(markdown, "hidden", rendered || state.output !== "markdown");
            if (state.output === "markdown") {
              write(markdown, "source", state.outputText);
              write(markdown, "streaming", state.outputPreliminary);
              write(markdown, "highlight", highlight);
            }
          }
        };
        draw();
        const unsubscribe = instance.subscribe(draw);
        const arrivals = new MutationObserver((records) => {
          // The lines and blocks the code blocks, Markdown view and result renderers render aren't parts.
          const arrived = records.some(
            (record) =>
              !(
                record.target instanceof Element &&
                record.target.closest("kind-code-block, kind-markdown, [data-tool-result]")
              ) &&
              [...record.addedNodes].some(
                (node) => node instanceof Element && !node.hasAttribute("data-tool-result"),
              ),
          );
          if (arrived) draw();
        });
        arrivals.observe(el, { childList: true, subtree: true });
        toolDraws.add(draw);
        return () => {
          toolDraws.delete(draw);
          unsubscribe();
          arrivals.disconnect();
        };
      },
    },
    trigger: { tag: "kind-tool-trigger", target: wrappedButton, display: "contents" },
    icon: "kind-tool-icon",
    title: "kind-tool-title",
    meta: "kind-tool-meta",
    approval: "kind-tool-approval",
    content: "kind-tool-content",
    command: { tag: "kind-tool-command", target: wrappedChild("pre"), display: "contents" },
    "command-toggle": { tag: "kind-tool-command-toggle", target: wrappedButton, display: "contents" },
    input: "kind-tool-input",
    "input-copy": { tag: "kind-tool-input-copy", target: wrappedButton, display: "contents" },
    output: "kind-tool-output",
    "output-copy": { tag: "kind-tool-output-copy", target: wrappedButton, display: "contents" },
    error: "kind-tool-error",
    retry: { tag: "kind-tool-retry", target: wrappedButton, display: "contents" },
  });
}

export type KindToolEvents = {
  openchange: UiChangeEvent<boolean, StepOpenChangeReason>;
  approve: KindConfirmationEvents["approve"];
  deny: KindConfirmationEvents["deny"];
  alwaysallow: KindConfirmationEvents["alwaysallow"];
  retry: CustomEvent<ToolRetryDetails & Pick<UiActionDetail, "waitUntil">>;
};

export interface KindToolElement
  extends UiElement<KindToolEvents>,
    ApprovalAttributes,
    AttributeProperties<typeof toolPrimitive, "api" | "open" | "call" | "heading" | "error" | "highlight"> {
  open: boolean;
  canRetry: boolean;
  call?: ToolOptions["call"];
  /** A string or a function of the call's status and input; a property. */
  heading?: ToolOptions["heading"];
  error?: ToolOptions["error"];
  highlight?: ToolOptions["highlight"];
  api: Pick<ToolApi, "isOpen" | "setOpen" | "expand" | "collapse" | "toggle">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-tool": KindToolElement;
    "kind-tool-trigger": HTMLElement;
    "kind-tool-icon": HTMLElement;
    "kind-tool-title": HTMLElement;
    "kind-tool-meta": HTMLElement;
    "kind-tool-approval": HTMLElement;
    "kind-tool-content": HTMLElement;
    "kind-tool-command": HTMLElement;
    "kind-tool-command-toggle": HTMLElement;
    "kind-tool-input": HTMLElement;
    "kind-tool-input-copy": HTMLElement;
    "kind-tool-output": HTMLElement;
    "kind-tool-output-copy": HTMLElement;
    "kind-tool-error": HTMLElement;
    "kind-tool-retry": HTMLElement;
  }
}
