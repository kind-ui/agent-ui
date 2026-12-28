import {
  type QuestionApi,
  type QuestionOptions,
  type QuestionState,
  type QuestionStepChangeReason,
  type QuestionValueChangeReason,
  questionPrimitive,
} from "@kind-ui/agent-ui/core";
import type { ActionDetails } from "@ui-sdk/core";
import { createParts, type UiActionDetail, wrappedButton } from "@ui-sdk/web";
import type {
  AttributeProperties,
  UiChangeEvent,
  UiCheckboxGroupElement,
  UiElement,
  UiPartElement,
  UiRadioGroupElement,
} from "@ui-sdk/web/events";
import "@ui-sdk/web/date-input";
import "@ui-sdk/web/input";
import "@ui-sdk/web/number-input";
import "@ui-sdk/web/password-input";
import { defineInternalCheckbox } from "./internal/checkbox.js";
import { defineInternalRadio } from "./internal/radio.js";
import { defineInternalSwitch } from "./internal/switch.js";
import { defineInternalTextarea } from "./internal/textarea.js";

type Question = NonNullable<QuestionOptions["questions"]>[number];

const PENDING_MARK = `<span data-kind-pending-mark="" data-status-mark="" data-status="running" aria-hidden="true"></span>`;
const DEFAULT_PARTS = `<kind-question-actions><kind-question-back><button>Back</button></kind-question-back><kind-question-submit><button>${PENDING_MARK}<span data-kind-label></span></button></kind-question-submit><kind-question-skip><button>${PENDING_MARK}<span data-kind-label></span></button></kind-question-skip><kind-question-status><span data-question-label></span></kind-question-status><kind-question-error>Answers not sent. Try again.</kind-question-error><kind-question-note></kind-question-note></kind-question-actions><kind-question-summary><span data-question-outcome><kind-question-summary-icon></kind-question-summary-icon><span data-question-label></span><kind-question-byline><time></time></kind-question-byline></span><dl></dl></kind-question-summary>`;
const CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;

// Parts this element wrote text into, and questions it added. A part someone wrote text into keeps it, and a question
// someone wrote stays, as React's children do. Kept across instances, because UI SDK rebuilds one when the element
// returns to the page.
const owned = new WeakSet<Element>();
// Radio groups the element named, so a page's own name stays.
const named = new WeakSet<Element>();
// The question each item this element fills was drawn from, and its field's kind, so a changed question is drawn again.
const drawn = new WeakMap<Element, Question>();
const drawnKind = new WeakMap<Element, string | undefined>();

// The default buttons hold their running mark beside a label span; a button someone wrote takes the label itself.
const label = (button: Element | null) => button?.querySelector("[data-kind-label]") ?? button;

const fill = (part: Element | null | undefined, text: string) => {
  if (!part || !(owned.has(part) || !part.textContent)) return;
  owned.add(part);
  if (part.textContent !== text) part.textContent = text;
};

const write = <Target extends object, Key extends keyof Target>(
  target: Target | null,
  key: Key,
  value: Target[Key],
) => {
  if (target && target[key] !== value) target[key] = value;
};

const element = (document: Document, tag: string, attributes: Record<string, string> = {}, text?: string) => {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  if (text !== undefined) el.textContent = text;
  return el;
};

// A typed answer's control, in the markup each UI SDK element reads as it connects.
const fieldControl = (document: Document, kind: string): Element => {
  switch (kind) {
    case "date":
      return element(document, "ui-date-input");
    case "number": {
      const control = element(document, "ui-number-input-control");
      control.append(element(document, "input"));
      const group = element(document, "ui-number-input-group");
      group.append(control);
      const root = element(document, "ui-number-input");
      root.append(group);
      return root;
    }
    case "boolean": {
      const control = element(document, "ui-switch");
      control.append(element(document, "ui-switch-thumb"));
      const wrapper = element(document, "kind-internal-switch");
      wrapper.append(control);
      return wrapper;
    }
    case "secret": {
      const toggle = element(document, "ui-password-input-toggle");
      toggle.append(element(document, "button", { "aria-label": "Show secret" }));
      // Hidden from agents, so only a person types a secret: its own `setValue` would bypass Question's.
      const root = element(document, "ui-password-input", { autocomplete: "off", "data-agent-hidden": "" });
      root.append(element(document, "input", { type: "password" }), toggle);
      return root;
    }
    default: {
      const root = element(document, "ui-input");
      root.append(element(document, "input"));
      return root;
    }
  }
};

type FieldKind = NonNullable<ReturnType<QuestionApi["fieldState"]>>["kind"];

/**
 * A question's prompt, description, its choices, text box or field, and its error, built from its data so no option
 * text is parsed as markup.
 */
const questionParts = (
  document: Document,
  question: Question,
  kind: FieldKind | undefined,
  answer: string | string[] | undefined,
): Element[] => {
  const prompt = element(document, "kind-question-prompt");
  const hint = element(document, "kind-question-item-description");
  const error = element(document, "kind-question-item-error");
  if (kind) {
    const field = element(document, "kind-question-field");
    field.append(fieldControl(document, kind));
    return [prompt, hint, field, error];
  }
  if (question.kind === "text") {
    const textarea = element(document, "textarea", { rows: "3" });
    const box = element(document, "ui-textarea");
    box.append(textarea);
    const wrapper = element(document, "kind-internal-textarea");
    wrapper.append(box);
    const text = element(document, "kind-question-text");
    text.append(wrapper);
    return [prompt, hint, text, error];
  }
  const single = question.kind === "single";
  const group = element(document, single ? "ui-radio-group" : "ui-checkbox-group");
  if (question.options?.some((option) => option.disabled)) group.setAttribute("data-agent-hidden", "");
  if (single) (group as UiRadioGroupElement).defaultValue = typeof answer === "string" ? answer : null;
  else (group as UiCheckboxGroupElement).defaultValue = Array.isArray(answer) ? answer : [];
  for (const [index, option] of (question.options ?? []).entries()) {
    const control = element(document, single ? "ui-radio" : "ui-checkbox", { value: option.value });
    if (option.disabled) control.setAttribute("disabled", "");
    const indicator = element(document, single ? "ui-radio-indicator" : "ui-checkbox-indicator");
    if (!single) indicator.innerHTML = CHECK;
    control.append(indicator);
    const text = element(document, "span", { "data-question-option-text": "" });
    text.append(element(document, "span", {}, option.label));
    if (option.description)
      text.append(element(document, "span", { "data-question-option-description": "" }, option.description));
    if (option.disabledReason)
      text.append(
        element(document, "span", { "data-question-option-description": "" }, option.disabledReason),
      );
    const label = element(document, "label", { "data-question-option": "" });
    label.append(control, text);
    if (index < 9)
      label.append(
        element(document, "span", { "aria-hidden": "true", "data-question-digit": "" }, String(index + 1)),
      );
    group.append(label);
  }
  const wrapper = element(document, single ? "kind-internal-radio" : "kind-internal-checkbox");
  wrapper.append(group);
  const choices = element(document, "kind-question-choices");
  choices.append(wrapper);
  return [prompt, hint, choices, element(document, "kind-question-preview"), error];
};

type Movable = Element & { moveBefore?: (node: Node, child: Node | null) => void };

// `moveBefore` keeps a focused question focused where the browser has it; `insertBefore` blurs it.
function move(form: Movable, item: Element, before: Element | null): void {
  if (form.moveBefore && item.isConnected) form.moveBefore(item, before);
  else form.insertBefore(item, before);
}

const sameOptions = (a: Question["options"] = [], b: Question["options"] = []) =>
  a.length === b.length &&
  a.every(
    (option, index) =>
      option.value === b[index]?.value &&
      option.label === b[index]?.label &&
      option.description === b[index]?.description &&
      option.disabled === b[index]?.disabled &&
      option.disabledReason === b[index]?.disabledReason,
  );

/**
 * Adds a question for each one the form lacks, in order before the actions, and removes the ones it added for
 * questions that left or that a written item replaced. Fills the items it added, and written ones left empty, again
 * when a question's kind or options change, so a new array with the same content keeps focus.
 */
const drawQuestions = (
  form: Movable,
  questions: Question[],
  kindOf: (question: Question) => FieldKind | undefined,
  answers: QuestionState["value"],
) => {
  const items = new Map<string | null, Element>();
  for (const child of form.querySelectorAll(":scope > kind-question-item")) {
    const value = child.getAttribute("value");
    const earlier = items.get(value);
    if (!earlier) items.set(value, child);
    else if (owned.has(child)) child.remove();
    else if (owned.has(earlier)) {
      earlier.remove();
      items.set(value, child);
    }
  }
  const ids = new Set<string | null>(questions.map((question) => question.id));
  for (const [id, child] of items) if (owned.has(child) && !ids.has(id)) child.remove();
  let previous: Element | null = null;
  for (const question of questions) {
    let child = items.get(question.id);
    if (!child) {
      child = form.ownerDocument.createElement("kind-question-item");
      child.setAttribute("value", question.id);
      owned.add(child);
    }
    if (drawn.has(child) || owned.has(child) || !child.firstChild) {
      const before = drawn.get(child);
      const kind = kindOf(question);
      if (
        before?.kind !== question.kind ||
        drawnKind.get(child) !== kind ||
        !sameOptions(before.options, question.options)
      )
        child.replaceChildren(
          ...questionParts(
            form.ownerDocument,
            question,
            kind,
            Object.hasOwn(answers, question.id) ? answers[question.id] : undefined,
          ),
        );
      drawnKind.set(child, kind);
      drawn.set(child, question);
    }
    const after: Element | null = previous
      ? previous.nextElementSibling
      : (form.querySelector(":scope > kind-question-item") ??
        form.querySelector(":scope > kind-question-actions"));
    if (owned.has(child) && after !== child) move(form, child, after);
    previous = child;
  }
};

const drawSummary = (list: Element | null, items: ReturnType<QuestionApi["summaryState"]>["items"]) => {
  if (!list || !(owned.has(list) || !list.firstChild)) return;
  owned.add(list);
  const document = list.ownerDocument;
  list.replaceChildren(
    ...items.map((item) => {
      const row = element(document, "div");
      row.append(element(document, "dt", {}, item.prompt));
      if (item.answer !== undefined || !item.attachments?.length) {
        row.append(
          element(
            document,
            "dd",
            item.answer === undefined ? { "data-empty": "" } : {},
            item.answer ?? "No answer",
          ),
        );
      }
      if (item.attachments?.length) {
        row.append(element(document, "dd", {}, item.attachments.map(({ name }) => name).join("\n")));
      }
      return row;
    }),
  );
};

// A `form` the element holds, else one it adds, so Enter on a choice submits as it does in React.
const ownForm = (el: HTMLElement): HTMLFormElement =>
  el.querySelector<HTMLFormElement>(":scope > form") ??
  el.appendChild(el.ownerDocument.createElement("form"));

type Writable = Element & Record<string, unknown>;

// Writes a typed answer's props onto the UI SDK elements its field holds.
const writeField = (field: Element, state: NonNullable<ReturnType<QuestionApi["fieldState"]>>) => {
  const find = (selector: string) => field.querySelector<Writable>(selector);
  const root = find(":scope > :is(ui-input, ui-date-input, ui-number-input, ui-password-input), ui-switch");
  write(root, "controller", state.controller);
  write(root, "readOnly", state.readOnly);
  const input = find("input:not([type=hidden])");
  if (state.kind === "date" || state.kind === "boolean") write(root, "ariaLabel", state.label);
  else write(input, "ariaLabel", state.label);
  if (state.kind === "input") {
    write(input, "type", state.type);
    write(input, "inputMode", state.inputMode ?? "");
  }
  if (state.kind === "number") {
    write(root, "min", state.min);
    write(root, "max", state.max);
  }
  if (state.kind === "input" || state.kind === "number" || state.kind === "secret")
    write(input, "placeholder", state.placeholder ?? "");
};

/**
 * `<kind-question label="Deploy questions">` fills in its form when it has no children. Set `questions`, `value` and
 * `submitted` as properties. The `can-submit`, `can-skip` and `can-cancel` attributes show Submit and Skip and let
 * Escape cancel, which fire `questionsubmit`, `skip` and `questioncancel` with the answers as `detail.value`: call
 * `event.detail.waitUntil(promise)` to keep the form locked until it settles. Write a `<kind-question-item value="…">` inside a `<form>` child to render a question
 * yourself; one written empty gets the question's prompt and its choices or text box.
 */
export function defineQuestion(): void {
  if (customElements.get("kind-question")) return;
  defineInternalRadio();
  defineInternalCheckbox();
  defineInternalTextarea();
  defineInternalSwitch();
  createParts(questionPrimitive, {
    root: {
      tag: "kind-question",
      target: ownForm,
      display: "contents",
      kinds: { canSubmit: "boolean", canSkip: "boolean", canCancel: "boolean" },
      // Without the attribute the callback is left out; with it, `@ui-sdk/web` fills it in with an event.
      options: (el) => {
        const { canSubmit, canSkip, canCancel } = el as KindQuestionElement;
        return {
          ...(!canSubmit && { onSubmit: undefined }),
          ...(!canSkip && { onSkip: undefined }),
          ...(!canCancel && { onCancel: undefined }),
        };
      },
      events: { onSubmit: "questionsubmit", onCancel: "questioncancel" },
      defaults: { agentConfirm: true },
      state: {
        value: {
          get: (api) => api.getValue(),
          set: (api, value) => api.setValue(value ?? {}),
        },
      },
      api: ["getValue", "setValue", "select", "setText"],
      render: (el, instance) => {
        const form = ownForm(el);
        if (!form.querySelector(":scope > kind-question-actions")) {
          form.insertAdjacentHTML("beforeend", DEFAULT_PARTS);
          form.prepend(
            el.ownerDocument.createElement("kind-question-description"),
            el.ownerDocument.createElement("kind-question-progress"),
          );
        }
        const api = instance.api as QuestionApi;
        const draw = () => {
          const state = instance.get() as QuestionState;
          drawQuestions(
            form,
            state.questions,
            (question) => api.fieldState(question.id, state)?.kind,
            state.value,
          );
          for (const item of form.querySelectorAll(":scope > kind-question-item")) {
            const id = item.getAttribute("value") ?? "";
            const question = state.questions.find((each) => each.id === id);
            if (!question) continue;
            const prompt = item.querySelector("kind-question-prompt");
            if (prompt && (owned.has(prompt) || !prompt.firstChild)) {
              owned.add(prompt);
              const required = prompt.querySelector("[data-question-required]");
              if (prompt.firstChild?.textContent !== question.prompt || !!required !== !!question.required) {
                prompt.replaceChildren(question.prompt);
                if (question.required)
                  prompt.append(
                    " ",
                    element(el.ownerDocument, "span", { "data-question-required": "" }, "Required"),
                  );
              }
            }
            const choices = api.choicesState(id, state);
            if (choices) {
              const group = item.querySelector<Element & { controller?: unknown; readOnly?: boolean }>(
                "kind-question-choices :is(ui-radio-group, ui-checkbox-group)",
              );
              write(group, "controller", choices.controller);
              write(group, "readOnly", choices.readOnly);
              // Named by its prompt's text (a render file can't write `aria-labelledby`), unless the page named a
              // group it wrote.
              if (
                group &&
                prompt &&
                choices.kind === "single" &&
                (named.has(group) ||
                  (!group.hasAttribute("aria-label") && !group.hasAttribute("aria-labelledby")))
              ) {
                named.add(group);
                write(group, "ariaLabel", prompt.textContent?.trim() ?? "");
              }
            }
            fill(item.querySelector("kind-question-preview"), api.previewState(id, state).text);
            fill(item.querySelector("kind-question-item-description"), question.description ?? "");
            fill(item.querySelector("kind-question-item-error"), api.errorText(id, state) ?? "");
            const field = api.fieldState(id, state);
            const fieldPart = item.querySelector("kind-question-field");
            if (field && fieldPart) writeField(fieldPart, field);
            const text = api.textState(id, state);
            if (text) {
              write(
                item.querySelector<Element & { controller?: unknown }>("kind-question-text ui-textarea"),
                "controller",
                text.controller,
              );
              const textarea = item.querySelector<HTMLTextAreaElement>("kind-question-text textarea");
              write(textarea, "readOnly", text.readOnly);
              write(textarea, "placeholder", text.placeholder ?? "");
              write(textarea, "ariaLabel", text.label);
            }
          }
          api.syncAnswers();
          fill(form.querySelector("kind-question-description"), state.description ?? "");
          const navigation = api.navigationState(state);
          fill(form.querySelector("kind-question-progress"), navigation.progress);
          fill(label(form.querySelector("kind-question-submit button")), navigation.label);
          fill(label(form.querySelector("kind-question-skip button")), state.skipLabel);
          fill(
            form.querySelector("kind-question-status [data-question-label]"),
            state.pressed === "skip"
              ? "Skipping"
              : state.pressed === "cancel"
                ? "Dismissing"
                : "Sending answers",
          );
          fill(form.querySelector("kind-question-note"), state.disabledReason ?? "");
          const time = form.querySelector<HTMLTimeElement>("kind-question-byline time");
          fill(time ?? form.querySelector("kind-question-byline"), state.byline);
          if (state.answeredAt) write(time, "dateTime", state.answeredAt);
          else time?.removeAttribute("datetime");
          const summary = api.summaryState(state);
          fill(
            form.querySelector("kind-question-summary [data-question-outcome] [data-question-label]"),
            summary.outcome,
          );
          drawSummary(form.querySelector("kind-question-summary dl"), summary.items);
        };
        draw();
        const unsubscribe = instance.subscribe(draw);
        // Parts and questions written or removed after the element connects redraw it.
        // The summary's rows are the element's own: judged by the record's target, since a removed row is detached.
        const arrivals = new MutationObserver((records) => {
          const changed = records.some(
            (record) =>
              !(record.target instanceof Element && record.target.closest("kind-question-summary dl")) &&
              [...record.addedNodes, ...record.removedNodes].some((node) => node instanceof Element),
          );
          if (changed) draw();
        });
        arrivals.observe(form, { childList: true, subtree: true });
        return () => {
          unsubscribe();
          arrivals.disconnect();
        };
      },
    },
    description: "kind-question-description",
    progress: "kind-question-progress",
    item: "kind-question-item",
    prompt: "kind-question-prompt",
    "item-description": "kind-question-item-description",
    choices: "kind-question-choices",
    text: "kind-question-text",
    field: "kind-question-field",
    "item-error": "kind-question-item-error",
    actions: "kind-question-actions",
    back: { tag: "kind-question-back", target: wrappedButton, display: "contents" },
    submit: { tag: "kind-question-submit", target: wrappedButton, display: "contents" },
    skip: { tag: "kind-question-skip", target: wrappedButton, display: "contents" },
    status: "kind-question-status",
    "status-icon": "kind-question-status-icon",
    error: "kind-question-error",
    summary: "kind-question-summary",
    "summary-icon": "kind-question-summary-icon",
    byline: "kind-question-byline",
    note: "kind-question-note",
    preview: "kind-question-preview",
  });
}

type AnswersEvent = CustomEvent<
  { value: NonNullable<QuestionOptions["value"]> } & ActionDetails & Pick<UiActionDetail, "waitUntil">
>;

export type KindQuestionEvents = {
  questionsubmit: AnswersEvent;
  skip: AnswersEvent;
  questioncancel: AnswersEvent;
  valuechange: UiChangeEvent<NonNullable<QuestionOptions["value"]>, QuestionValueChangeReason>;
  stepchange: UiChangeEvent<number, QuestionStepChangeReason>;
};

export interface KindQuestionElement
  extends UiElement<KindQuestionEvents>,
    AttributeProperties<
      typeof questionPrimitive,
      "api" | "questions" | "value" | "defaultValue" | "submitted"
    > {
  canSubmit: boolean;
  canSkip: boolean;
  canCancel: boolean;
  questions?: QuestionOptions["questions"];
  value: NonNullable<QuestionOptions["value"]>;
  defaultValue?: QuestionOptions["defaultValue"];
  submitted?: QuestionOptions["submitted"];
  submittedAttachments?: QuestionOptions["submittedAttachments"];
  api: Pick<QuestionApi, "getValue" | "setValue" | "select" | "setText">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-question": KindQuestionElement;
    "kind-question-item": UiPartElement<typeof questionPrimitive, "item", "value">;
    "kind-question-description": HTMLElement;
    "kind-question-progress": HTMLElement;
    "kind-question-prompt": HTMLElement;
    "kind-question-item-description": HTMLElement;
    "kind-question-choices": HTMLElement;
    "kind-question-text": HTMLElement;
    "kind-question-field": HTMLElement;
    "kind-question-item-error": HTMLElement;
    "kind-question-actions": HTMLElement;
    "kind-question-back": HTMLElement;
    "kind-question-submit": HTMLElement;
    "kind-question-skip": HTMLElement;
    "kind-question-status": HTMLElement;
    "kind-question-status-icon": HTMLElement;
    "kind-question-error": HTMLElement;
    "kind-question-summary": HTMLElement;
    "kind-question-summary-icon": HTMLElement;
    "kind-question-byline": HTMLElement;
    "kind-question-note": HTMLElement;
    "kind-question-preview": HTMLElement;
  }
}
