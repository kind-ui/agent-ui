import {
  type ActionDetails,
  announce,
  type ChangeDetails,
  createChange,
  createFocusRecovery,
  createRovingFocus,
  type SlotDefinition,
  selects,
} from "@ui-sdk/core";
import { type CheckboxGroupController, createCheckboxGroupController } from "@ui-sdk/core/checkbox";
import { createDateInputController, type DateInputController } from "@ui-sdk/core/date-input";
import { createInputController, type InputController } from "@ui-sdk/core/input";
import { createNumberInputController, type NumberInputController } from "@ui-sdk/core/number-input";
import { createPasswordInputController, type PasswordInputController } from "@ui-sdk/core/password-input";
import { createRadioGroupController, type RadioGroupController } from "@ui-sdk/core/radio";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { createSwitchController, type SwitchController } from "@ui-sdk/core/switch";
import type { Answers, Question, QuestionOption } from "../../types/index.js";
import { actionSource } from "../action-source.js";
import { bylineText } from "../byline.js";
import { definePrimitive } from "../define-primitive.js";
import { cached, memo } from "../memo.js";
import { enter, type MotionMode } from "../motion/index.js";
import { createPendingAction } from "../pending.js";
import {
  answerError,
  answerOf,
  answerText,
  applyAnswer,
  isAnswered,
  isChoiceDisabled,
  isTyped,
  missingAnswers,
} from "./answers.js";

/** `"input-change"`: a person chose an option or typed. `"imperative"`: an `api` call, like an agent's `select`. */
export type QuestionValueChangeReason = "input-change" | "imperative";

/** What moved the step: Next or Submit, Back, or new questions. */
export type QuestionStepChangeReason = "next-press" | "back-press" | "reset";

/**
 * Called with the answers. Return a promise to keep the form locked until it settles: a rejection unlocks it and
 * keeps every answer. `details.source` says who acted, like `"mouse"`, `"keyboard"` or `"agent"`.
 */
export type QuestionCallback = (answers: Answers, details: ActionDetails) => unknown;

export type QuestionOptions = {
  /** The questions, in order, each its own fieldset in one form. Defaults to none. */
  questions?: Question[];
  /**
   * Show one question at a time, with progress and Back and Next buttons.
   * @default false
   */
  stepByStep?: boolean;
  /** The current question's index in step mode. Passing it controls the step: change it in `onStepChange`. */
  step?: number | undefined;
  /** The step at first, when `step` isn't passed. @default 0 */
  defaultStep?: number | undefined;
  /** Called when the step changes, with what caused it. Cancel `details` to refuse the change. */
  onStepChange?: ((step: number, details: ChangeDetails<QuestionStepChangeReason>) => void) | undefined;
  /**
   * The answers by question id. Passing it controls them: change them in `onValueChange`. Don't pass it with
   * `defaultValue`. A `secret`'s answer is never in it: only `onSubmit` gets one.
   */
  value?: Answers;
  /** The answers at first, when `value` isn't passed. */
  defaultValue?: Answers;
  /** Called when an answer changes, with what caused it. Cancel `details` to refuse the change. */
  onValueChange?: (value: Answers, details: ChangeDetails<QuestionValueChangeReason>) => void;
  /**
   * Called with the answers when they're sent, a `secret`'s included. Shows Submit while set, available once every
   * required question has an answer and every answer fits its question.
   */
  onSubmit?: QuestionCallback | undefined;
  /** Called with the answers so far when the questions are skipped. Shows Skip while set. */
  onSkip?: QuestionCallback | undefined;
  /**
   * Called with the answers so far when a person dismisses the questions with Escape, or an agent calls `cancel`,
   * without choosing Submit or Skip: MCP elicitation's `"cancel"`, beside Skip's `"decline"`.
   */
  onCancel?: QuestionCallback | undefined;
  /** A line above the questions, like who asks and why. */
  description?: string;
  /**
   * The answers the host recorded, shown read-only in the form's place. Until it's set, a sent or skipped form stays
   * locked; pass `{}` for skipped questions.
   */
  submitted?: Answers;
  /** Files recorded with the submitted answers, keyed by question id. Only the file names are shown. */
  submittedAttachments?: QuestionSubmittedAttachments;
  /** Who answered, like "Alex", shown in the summary beside `answeredAt`. */
  answeredBy?: string | undefined;
  /** When the questions were answered, as an ISO 8601 date-time, shown in the summary. */
  answeredAt?: string | undefined;
  /** The time zone `answeredAt` reads in, like "Europe/Paris". Defaults to UTC, so server markup agrees. */
  timeZone?: string | undefined;
  /**
   * Shows the questions but lets no one answer, like when the run has ended or the person may not answer.
   * `disabledReason` says why.
   * @default false
   */
  disabled?: boolean | undefined;
  /** Why no one can answer, shown in the actions row while `disabled`, like "Only the owner can answer". */
  disabledReason?: string | undefined;
  /**
   * Names the form, like "Deploy questions".
   * @default "Questions"
   */
  label?: string;
  /** @default "Submit" */
  submitLabel?: string;
  /** @default "Skip" */
  skipLabel?: string;
  /**
   * Whether an agent's `submit` and `skip` wait for a person to confirm (spec §6).
   * @default true
   */
  agentConfirm?: boolean;
  /**
   * How new questions and the summary fade in. `"auto"` follows `prefers-reduced-motion`.
   * @default "auto"
   */
  motion?: MotionMode;
};

export type QuestionState = {
  /** Whether the form shows one question at a time. */
  stepByStep: boolean;
  /** The current question's index in step mode. */
  step: number;
  /** The prompt that holds the guided form's prompt tab stop. */
  focusedPrompt: string | null;
  /** The `label`, else "Questions". */
  label: string;
  /** The `description` option. */
  description: string | undefined;
  /** The `questions` option. */
  questions: Question[];
  /** The questions by id, so a question's update reaches only its own parts. */
  questionsById: Record<string, Question>;
  /** The answers; the owner's `value` when controlled. Never a `secret`'s. */
  value: Answers;
  /** How many characters each `secret` holds, by question id, so it can be checked without its text. */
  secretLengths: Record<string, number>;
  /** The `submitted` option. */
  submitted: Answers | undefined;
  submittedAttachments: QuestionSubmittedAttachments | undefined;
  /** Who answered and when, from `answeredBy` and `answeredAt`: "Alex · Nov 17, 2026, 10:02 AM". */
  byline: string;
  /** The `answeredAt` option. */
  answeredAt: string | undefined;
  /** The `disabled` option. */
  disabled: boolean;
  /** The `disabledReason` option. */
  disabledReason: string | undefined;
  /** Whether a promise `onSubmit` or `onSkip` returned is still pending. */
  pending: boolean;
  /** Whether the answers were sent or skipped and the host hasn't passed `submitted` yet. */
  sent: boolean;
  /** Whether the last submission failed, so the error shows. */
  failed: boolean;
  /** The button that was pressed, while its call is pending or sent. */
  pressed: "submit" | "skip" | "cancel" | undefined;
  /** Whether `onSubmit` is set. */
  canSubmit: boolean;
  /** Whether `onSkip` is set. */
  canSkip: boolean;
  /** Whether `onCancel` is set. */
  canCancel: boolean;
  /** The `submitLabel`, else "Submit". */
  submitLabel: string;
  /** The `skipLabel`, else "Skip". */
  skipLabel: string;
  /** The `agentConfirm` option. */
  agentConfirm: boolean;
  /** The `motion` option. */
  motion: MotionMode;
};

/** What a choice group's render function gets: pass `controller`, `defaultValue` and `readOnly` to the group, and name a radio group with `labelledBy`. */
export type QuestionChoicesState =
  | {
      kind: "single";
      options: QuestionOption[];
      controller: RadioGroupController;
      defaultValue: string | null;
      readOnly: boolean;
      /** Keep the group out of the agent snapshot when its controller could bypass a disabled choice. */
      agentHidden: "" | undefined;
      /** The id of the question's prompt, which names the radio group through `aria-labelledby`. */
      labelledBy: string;
    }
  | {
      kind: "multiple";
      options: QuestionOption[];
      controller: CheckboxGroupController;
      defaultValue: string[];
      readOnly: boolean;
      agentHidden: "" | undefined;
    };

/** What a text answer's render function gets: pass all but `label` to the Textarea, and name it with `label`. */
export type QuestionTextState = {
  controller: InputController;
  defaultValue: string;
  readOnly: boolean;
  placeholder: string | undefined;
  /** The question's prompt. */
  label: string;
};

type FieldBase = {
  /** The question's prompt, which names the control. */
  label: string;
  readOnly: boolean;
};

/**
 * What a typed answer's render function gets, by `kind`: pass every key but `kind` and `label` to the control and
 * name it with `label`. `"input"` is UI SDK's Input, `"date"` its Date Input, `"number"` its Number Input (a whole
 * number), `"boolean"` a Switch and `"secret"` a Password Input.
 */
export type QuestionFieldState =
  | (FieldBase & {
      kind: "input";
      type: "email" | "url" | "datetime-local" | "text";
      /** `"decimal"` for a number that needn't be whole, which a Number Input would round to its step. */
      inputMode: "decimal" | undefined;
      controller: InputController;
      defaultValue: string;
      placeholder: string | undefined;
    })
  | (FieldBase & { kind: "date"; controller: DateInputController; defaultValue: string | null })
  | (FieldBase & {
      kind: "number";
      controller: NumberInputController;
      defaultValue: number | null;
      min: number | undefined;
      max: number | undefined;
      placeholder: string | undefined;
    })
  | (FieldBase & { kind: "boolean"; controller: SwitchController; defaultChecked: boolean })
  | (FieldBase & { kind: "secret"; controller: PasswordInputController; placeholder: string | undefined });

export type QuestionSubmittedAttachments = Readonly<Record<string, readonly { name: string }[]>>;
export type QuestionSummaryItem = {
  id: string;
  prompt: string;
  answer: string | undefined;
  attachments?: readonly { name: string }[];
};
export type QuestionPreviewState = { text: string };

export type QuestionApi = {
  /**
   * Chooses `value` for a single or multiple choice question, toggling it in a multiple one. Returns `false` for an
   * unknown question or option, a text question, or while the form is locked.
   */
  select: (questionId: string, value: string) => boolean;
  /**
   * Writes a typed answer: text, a number's digits, or `"true"` or `"false"`. Returns `false` for an unknown, choice
   * or `secret` question (a person types a secret), a yes-or-no answer other than those two, or while the form is
   * locked.
   */
  setText: (questionId: string, text: string) => boolean;
  /** Calls `onSubmit`. Offered only while it's set, every required question has an answer and nothing is pending. */
  readonly submit: (() => void) | undefined;
  /** Calls `onSkip`. Offered only while it's set and nothing is pending. */
  readonly skip: (() => void) | undefined;
  /** Calls `onCancel`. Offered only while it's set and nothing is pending. */
  readonly cancel: (() => void) | undefined;
  /** The answers. */
  getValue: () => Answers;
  /**
   * Replaces the answers, as `onValueChange` reports with `"imperative"`. Returns `false` when the change was
   * canceled, or while the form is locked or answered.
   */
  setValue: (answers: Answers) => boolean;
  /** The `questions`. */
  getQuestions: () => Question[];
  /** Submits, skips or cancels as a press or Escape does. Called by the root, submit and skip slots. */
  press: (action: "submit" | "skip" | "cancel", event?: Event) => void;
  /** Advances one step, or submits on the last step or in form mode. */
  pressPrimary: (event?: Event) => void;
  /** Goes back one step without changing the answers. */
  previous: () => void;
  /** Focuses the current prompt without editing its answer. */
  roving: ReturnType<typeof createRovingFocus<QuestionState, QuestionPartProps>>;
  /** Selects an option by its digit shortcut. */
  pickDigit: (questionId: string, event: KeyboardEvent) => void;
  /** Gives the step counter and primary button their labels. */
  navigationState: (state: QuestionState) => { progress: string; label: string };
  /** Takes a person's answer from the question's control. Called by the choices, text and field slots. */
  readAnswer: (questionId: string, event: Event) => void;
  /** Writes the answers into every group and text box whose controller is attached. Web calls it as they arrive. */
  syncAnswers: () => void;
  /** Hands a choice group its props. */
  choicesState: (questionId: string, state: QuestionState) => QuestionChoicesState | undefined;
  /** Hands a text box its props. */
  textState: (questionId: string, state: QuestionState) => QuestionTextState | undefined;
  /** Hands a typed answer's control its props. */
  fieldState: (questionId: string, state: QuestionState) => QuestionFieldState | undefined;
  /** Why the question's answer doesn't fit, in words, or `undefined` when it fits. */
  errorText: (questionId: string, state: QuestionState) => string | undefined;
  /** The summary's outcome and each question with its answer in words. */
  summaryState: (state: QuestionState) => { outcome: string; items: QuestionSummaryItem[] };
  /** The chosen option's `preview` for the question's preview part. */
  previewState: (questionId: string, state: QuestionState) => QuestionPreviewState;
  /** Moves focus to the summary when Submit or Skip leaves while focused. */
  recovery: ReturnType<typeof createFocusRecovery>;
  /** Fades in a question added after the first frame. Called by the item slot. */
  bindQuestion: (el: HTMLElement, questionId: string) => void;
  /** Fades in the summary when it replaces the form after the first frame. Called by the summary slot. */
  enterSummary: (el: HTMLElement) => void;
  /** Starts counting questions as new after the first frame. Called by the root slot. */
  bindRoot: () => () => void;
};

type Slot<
  Props extends BaseSlotProps = BaseSlotProps,
  Public extends object = Record<never, never>,
> = SlotDefinition<QuestionState, QuestionApi, Props, Public>;

type QuestionProps = { value: string } & BaseSlotProps;
type QuestionPartProps = { value?: string } & BaseSlotProps;

type QuestionSlots = {
  root: Slot<BaseSlotProps, { questions: Question[] }>;
  description: Slot<BaseSlotProps, { label: string }>;
  progress: Slot<BaseSlotProps, { label: string }>;
  item: Slot<QuestionProps, { kind: Question["kind"] }>;
  prompt: Slot<QuestionPartProps, { prompt: string; required: boolean }>;
  "item-description": Slot<QuestionPartProps, { label: string }>;
  choices: Slot<QuestionPartProps, QuestionChoicesState | Record<never, never>>;
  text: Slot<QuestionPartProps, QuestionTextState | Record<never, never>>;
  field: Slot<QuestionPartProps, QuestionFieldState | Record<never, never>>;
  "item-error": Slot<QuestionPartProps, { label: string }>;
  actions: Slot;
  back: Slot;
  submit: Slot<BaseSlotProps, { label: string }>;
  skip: Slot<BaseSlotProps, { label: string }>;
  status: Slot<BaseSlotProps, { label: string }>;
  "status-icon": Slot;
  error: Slot;
  summary: Slot<BaseSlotProps, { outcome: string; items: QuestionSummaryItem[] }>;
  byline: Slot<BaseSlotProps, { text: string; at: string | undefined }>;
  note: Slot<BaseSlotProps, { label: string }>;
  preview: Slot<QuestionPartProps, QuestionPreviewState>;
  "summary-icon": Slot;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type QuestionPrimitive = ReturnType<
  typeof definePrimitive<QuestionOptions, QuestionState, QuestionApi, QuestionSlots>
>;

type Control =
  | { kind: "single"; controller: RadioGroupController; initial: string | null }
  | { kind: "multiple"; controller: CheckboxGroupController; initial: string[] }
  | { kind: "text" | "input"; controller: InputController; initial: string }
  | { kind: "date"; controller: DateInputController; initial: string | null }
  | { kind: "number"; controller: NumberInputController; initial: number | null }
  | { kind: "boolean"; controller: SwitchController; initial: boolean }
  | { kind: "secret"; controller: PasswordInputController; initial: "" };

type FieldKind = QuestionFieldState["kind"];

/** The control a question's answer is given with: a choice group, a text box, or a typed field. */
const controlKind = (question: Question): Control["kind"] => {
  if (question.kind === "text")
    return question.format === "date" ? "date" : question.format ? "input" : "text";
  if (question.kind === "number") return question.integer ? "number" : "input";
  return question.kind;
};

const fieldKind = (question: Question | undefined): FieldKind | undefined => {
  const kind = question && controlKind(question);
  return kind === "single" || kind === "multiple" || kind === "text" ? undefined : kind;
};

const INPUT_TYPES = { email: "email", uri: "url", "date-time": "datetime-local" } as const;

const toNumber = (answer: string | string[] | undefined) => {
  const number = typeof answer === "string" && answer.trim() !== "" ? Number(answer) : Number.NaN;
  return Number.isFinite(number) ? number : null;
};

const noQuestions: Question[] = [];
const noAnswers: Answers = {};

const byId = memo((questions: Question[]) =>
  Object.fromEntries(questions.map((question) => [question.id, question])),
);
const availableQuestions = new WeakMap<Question[], Question[]>();
const needsDisabled = (option: QuestionOption) => !option.disabled && isChoiceDisabled(option);
const withChoiceAvailability = (questions: Question[]) =>
  cached(availableQuestions, questions, (questions) => {
    let resolved: Question[] | undefined;
    for (const [index, question] of questions.entries()) {
      if (!question.options?.some(needsDisabled)) continue;
      resolved ??= [...questions];
      resolved[index] = {
        ...question,
        options: question.options.map((option) =>
          needsDisabled(option) ? { ...option, disabled: true } : option,
        ),
      };
    }
    return resolved ?? questions;
  });
// Ids are host data, so one like `toString` must not find `Object`'s own.
const questionOf = (state: QuestionState, id: string): Question | undefined =>
  Object.hasOwn(state.questionsById, id) ? state.questionsById[id] : undefined;
const keyOf = (questions: readonly Question[]) => questions.map((question) => question.id).join("\n");

// Reads `options` by name rather than spreading it: on Web Components, `@ui-sdk/web` fills in the callbacks on read.
const presentation = (options: QuestionOptions) => {
  const questions = withChoiceAvailability(options.questions ?? noQuestions);
  return {
    label: options.label ?? "Questions",
    description: options.description || undefined,
    questions,
    questionsById: byId(questions),
    stepByStep: options.stepByStep ?? false,
    submitted: options.submitted,
    submittedAttachments: options.submittedAttachments,
    byline: bylineText({ by: options.answeredBy, at: options.answeredAt }, options.timeZone),
    answeredAt: options.answeredAt,
    disabled: options.disabled ?? false,
    disabledReason: options.disabledReason,
    canSubmit: options.onSubmit !== undefined,
    canSkip: options.onSkip !== undefined,
    canCancel: options.onCancel !== undefined,
    submitLabel: options.submitLabel ?? "Submit",
    skipLabel: options.skipLabel ?? "Skip",
    agentConfirm: options.agentConfirm ?? true,
    motion: options.motion ?? "auto",
  };
};

const secretIds = memo(
  (questions: Question[]) => new Set(questions.filter((q) => q.kind === "secret").map((q) => q.id)),
);
/** The answers without any `secret`'s, which a host might have passed in `value`. */
const withoutSecrets = memo((questions: Question[], answers: Answers): Answers => {
  const secrets = secretIds(questions);
  return Object.keys(answers).some((id) => secrets.has(id))
    ? Object.fromEntries(Object.entries(answers).filter(([id]) => !secrets.has(id)))
    : answers;
});

// What the checks read: the answers, with each secret's length standing in for its text.
const checked = memo((value: Answers, secretLengths: Record<string, number>): Answers => {
  const lengths = Object.entries(secretLengths);
  return lengths.length === 0
    ? value
    : { ...value, ...Object.fromEntries(lengths.map(([id, length]) => [id, "\u2022".repeat(length)])) };
});
const missingOf = memo(missingAnswers);
const errorsOf = memo((questions: Question[], answers: Answers) => {
  const errors: Record<string, string> = {};
  for (const question of questions) {
    const error = answerError(question, answerOf(answers, question.id));
    if (error) errors[question.id] = error;
  }
  return errors;
});
const missing = (state: QuestionState) =>
  missingOf(state.questions, checked(state.value, state.secretLengths));
const errors = (state: QuestionState) => errorsOf(state.questions, checked(state.value, state.secretLengths));
const errorOf = (state: QuestionState, id: string) =>
  Object.hasOwn(errors(state), id) ? errors(state)[id] : undefined;
const isBlocked = (state: QuestionState) =>
  missing(state).length > 0 || Object.keys(errors(state)).length > 0;

const isLocked = (state: QuestionState) => state.pending || state.sent;
/** Whether no one can change the answers now: a call is in flight or sent, or the form is `disabled`. */
const isFrozen = (state: QuestionState) => isLocked(state) || state.disabled;
const clampStep = (step: number, questions: readonly Question[]) =>
  Math.max(0, Math.min(Math.trunc(step) || 0, questions.length - 1));
const isAnswering = (state: QuestionState) => state.submitted === undefined;
const hasSteps = (state: QuestionState) => state.stepByStep && state.questions.length > 1;
const hasNext = (state: QuestionState) => hasSteps(state) && state.step < state.questions.length - 1;
const isCurrent = (state: QuestionState, id: string) =>
  !hasSteps(state) || state.questions[state.step]?.id === id;
const firstInvalidStep = (state: QuestionState) => {
  const required = missing(state);
  return state.questions.findIndex(({ id }) => required.includes(id) || errorOf(state, id) !== undefined);
};
const primaryBlocked = (state: QuestionState) => {
  if (state.disabled) return !hasNext(state);
  if (!hasSteps(state)) return isBlocked(state);
  if (!hasNext(state)) return firstInvalidStep(state) === state.step;
  const id = state.questions[state.step]?.id;
  return id === undefined || missing(state).includes(id) || errorOf(state, id) !== undefined;
};

const sameAnswer = (a: string | string[] | null | undefined, b: string | string[] | null | undefined) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((item, index) => item === b[index])
    : (a ?? null) === (b ?? null);

// A question's parts hear only about their own question and answer.
const ownQuestion = selects<QuestionState, QuestionApi, QuestionPartProps>({
  questionsById: ({ key }) => [key],
  value: ({ key }) => [key],
  secretLengths: ({ key }) => [key],
  questions: [],
  label: [],
});

const fromQuestion = { value: { kind: "string", from: "item" } } as const;

const noState = {};
const partId = (part: string) => (id: string, questionId: string) =>
  `${id}-${part}-${encodeURIComponent(questionId)}`;
const promptId = partId("prompt");
const hintId = partId("description");
const errorId = partId("error");
const rootState = memo((questions: Question[]) => ({ questions }));
const labelStates = new Map<string, { label: string }>();
const labelState = (label: string) => {
  let state = labelStates.get(label);
  if (!state) {
    state = { label };
    labelStates.set(label, state);
  }
  return state;
};
const promptStates = new WeakMap<Question, { prompt: string; required: boolean }>();
const noPrompt = { prompt: "", required: false };
const promptState = (question: Question | undefined) => {
  if (!question) return noPrompt;
  let state = promptStates.get(question);
  if (!state) {
    state = { prompt: question.prompt, required: question.required ?? false };
    promptStates.set(question, state);
  }
  return state;
};

const previewStates = new WeakMap<QuestionOption, QuestionPreviewState>();
const noPreview: QuestionPreviewState = { text: "" };
/** The chosen option with a preview: a single choice, else the last chosen of several that has one. */
const previewOf = (question: Question | undefined, answers: Answers) => {
  const answer = question && answerOf(answers, question.id);
  const chosen = Array.isArray(answer) ? answer : answer ? [answer] : [];
  for (let index = chosen.length - 1; index >= 0; index--) {
    const option = question?.options?.find((each) => each.value === chosen[index]);
    if (option?.preview) return option;
  }
  return undefined;
};
const previewState = (option: QuestionOption | undefined) => {
  if (!option?.preview) return noPreview;
  let state = previewStates.get(option);
  if (!state) {
    state = { text: option.preview };
    previewStates.set(option, state);
  }
  return state;
};

const hasAnswers = (answers: Answers | undefined) =>
  Object.values(answers ?? noAnswers).some((answer) => isAnswered(answer));

const attachmentsOf = (attachments: QuestionSubmittedAttachments | undefined, id: string) =>
  attachments && Object.hasOwn(attachments, id) ? attachments[id] : undefined;

const hasSubmission = (
  submitted: Answers | undefined,
  attachments: QuestionSubmittedAttachments | undefined,
  questions: readonly Question[],
) =>
  submitted !== undefined &&
  (hasAnswers(submitted) || questions.some(({ id }) => attachmentsOf(attachments, id)?.length));

type TextControl = Extract<Control, { kind: "text" | "input" }>;

const noOptions: QuestionOption[] = [];

const choicesOf = (
  current: Control,
  options: QuestionOption[],
  labelledBy: string,
  readOnly: boolean,
): QuestionChoicesState | undefined => {
  const agentHidden = options.some((option) => option.disabled) ? "" : undefined;
  return current.kind === "single"
    ? {
        kind: "single",
        options,
        controller: current.controller,
        defaultValue: current.initial,
        readOnly,
        agentHidden,
        labelledBy,
      }
    : current.kind === "multiple"
      ? {
          kind: "multiple",
          options,
          controller: current.controller,
          defaultValue: current.initial,
          readOnly,
          agentHidden,
        }
      : undefined;
};

const textOf = (
  current: TextControl,
  placeholder: string | undefined,
  label: string,
  readOnly: boolean,
): QuestionTextState => ({
  controller: current.controller,
  defaultValue: current.initial,
  readOnly,
  placeholder,
  label,
});

const fieldOf = (current: Control, question: Question, readOnly: boolean): QuestionFieldState | undefined => {
  const label = question.prompt;
  const { placeholder } = question;
  switch (current.kind) {
    case "input":
      return {
        kind: "input",
        type: question.format ? INPUT_TYPES[question.format as keyof typeof INPUT_TYPES] : "text",
        inputMode: question.kind === "number" ? "decimal" : undefined,
        controller: current.controller,
        defaultValue: current.initial,
        placeholder,
        label,
        readOnly,
      };
    case "date":
      return { kind: "date", controller: current.controller, defaultValue: current.initial, label, readOnly };
    case "number":
      return {
        kind: "number",
        controller: current.controller,
        defaultValue: current.initial,
        min: question.min,
        max: question.max,
        placeholder,
        label,
        readOnly,
      };
    case "boolean":
      return {
        kind: "boolean",
        controller: current.controller,
        defaultChecked: current.initial,
        label,
        readOnly,
      };
    case "secret":
      return { kind: "secret", controller: current.controller, placeholder, label, readOnly };
    default:
      return undefined;
  }
};

export const questionPrimitive: QuestionPrimitive = definePrimitive<
  QuestionOptions,
  QuestionState,
  QuestionApi,
  QuestionSlots
>({
  name: "kind-question",
  options: {
    questions: "value",
    stepByStep: "boolean",
    step: "number",
    defaultStep: "number",
    onStepChange: "callback",
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    onSubmit: "action",
    onSkip: "action",
    onCancel: "action",
    submitted: "value",
    submittedAttachments: "value",
    answeredBy: "string",
    answeredAt: "string",
    timeZone: "string",
    disabled: "boolean",
    disabledReason: "string",
    label: "string",
    description: "string",
    submitLabel: "string",
    skipLabel: "string",
    agentConfirm: "boolean",
    motion: "string",
  },
  state: (options) => {
    if (options.value !== undefined && options.defaultValue !== undefined) {
      throw new TypeError("Question: value and defaultValue are mutually exclusive");
    }
    const shown = presentation(options);
    return {
      ...shown,
      step: clampStep(options.step ?? options.defaultStep ?? 0, shown.questions),
      focusedPrompt: null,
      value: withoutSecrets(shown.questions, options.value ?? options.defaultValue ?? noAnswers),
      secretLengths: {},
      pending: false,
      sent: false,
      failed: false,
      pressed: undefined,
    };
  },
  sync: (options) => {
    const shown = presentation(options);
    return {
      ...shown,
      ...(options.value === undefined ? {} : { value: withoutSecrets(shown.questions, options.value) }),
      ...(options.step === undefined ? {} : { step: clampStep(options.step, shown.questions) }),
    };
  },
  controlled: ["value", "step"],
  api: (context) => {
    const { store } = context;
    const change = createChange(context);
    const roving = createRovingFocus<QuestionState, QuestionPartProps>(context, {
      slot: "prompt",
      key: "focusedPrompt",
      focusable: ({ key }) => {
        const state = store.get();
        return hasSteps(state) && isCurrent(state, key);
      },
    });
    const pending = createPendingAction(context, {
      state: "pending",
      key: () => keyOf(store.get().questions),
    });
    const controls = new Map<string, Control>();
    // Secrets by question id, kept out of the store so no snapshot, render or callback but `onSubmit` sees one.
    const secrets = new Map<string, string>();
    const known = new Set(store.get().questions.map((question) => question.id));
    let mounting = true;
    let reported = { key: keyOf(store.get().questions), submitted: store.get().submitted };
    let recordedAnswer = hasSubmission(
      store.get().submitted,
      store.get().submittedAttachments,
      store.get().questions,
    );
    let stepped = store.get().stepByStep;

    context.onOptions((options) => {
      const key = keyOf(options.questions ?? noQuestions);
      const { submitted } = options;
      const stepByStep = options.stepByStep ?? false;
      if ((key !== reported.key || stepped !== stepByStep) && store.get().step !== 0)
        change("step", 0, { reason: "reset" });
      stepped = stepByStep;
      const hasRecordedAnswer = hasSubmission(
        submitted,
        options.submittedAttachments,
        options.questions ?? noQuestions,
      );
      if (
        submitted !== undefined &&
        !mounting &&
        (reported.submitted === undefined || recordedAnswer !== hasRecordedAnswer)
      ) {
        announce(hasRecordedAnswer ? "Answered" : "Skipped", { priority: "polite" });
      }
      recordedAnswer = hasRecordedAnswer;
      if (key === reported.key && submitted === reported.submitted) return;
      const answered = submitted !== undefined && reported.submitted === undefined;
      if (key !== reported.key) forget(options);
      if (answered) dropSecrets(() => false);
      reported = { key, submitted };
      // Spec §4.1: the lock holds until the host records the answers or replaces the questions.
      pending.release();
      store.set({ sent: false, failed: false, pressed: undefined });
    });

    const dropSecrets = (keep: (id: string) => boolean) => {
      for (const id of secrets.keys()) if (!keep(id)) secrets.delete(id);
      const { secretLengths } = store.get();
      if (Object.keys(secretLengths).some((id) => !keep(id)))
        store.set({
          secretLengths: Object.fromEntries(Object.entries(secretLengths).filter(([id]) => keep(id))),
        });
    };

    // New questions start a new round: answers and controllers for questions that left are dropped.
    const forget = (options: QuestionOptions) => {
      const ids = new Set((options.questions ?? noQuestions).map((question) => question.id));
      for (const id of controls.keys()) if (!ids.has(id)) controls.delete(id);
      dropSecrets((id) => ids.has(id));
      if (options.value !== undefined) return;
      const { value } = store.get();
      const kept = Object.entries(value).filter(([id]) => ids.has(id));
      if (kept.length < Object.keys(value).length)
        change("value", Object.fromEntries(kept), { reason: "imperative" });
    };

    const create = (kind: Control["kind"], answer: string | string[] | undefined): Control => {
      const text = typeof answer === "string" ? answer : "";
      switch (kind) {
        case "single":
          return {
            kind,
            controller: createRadioGroupController(),
            initial: typeof answer === "string" ? answer : null,
          };
        case "multiple":
          return {
            kind,
            controller: createCheckboxGroupController(),
            initial: Array.isArray(answer) ? answer : [],
          };
        case "date":
          return { kind, controller: createDateInputController(), initial: text || null };
        case "number":
          return { kind, controller: createNumberInputController(), initial: toNumber(answer) };
        case "boolean":
          return { kind, controller: createSwitchController(), initial: answer === "true" };
        case "secret":
          return { kind, controller: createPasswordInputController(), initial: "" };
        default:
          return { kind, controller: createInputController(), initial: text };
      }
    };
    const control = (question: Question): Control => {
      const kind = controlKind(question);
      const existing = controls.get(question.id);
      if (existing?.kind === kind) return existing;
      const created = create(kind, answerOf(store.get().value, question.id));
      controls.set(question.id, created);
      return created;
    };

    // What the control shows, as an answer: `undefined` until it's attached, `null` while empty.
    const shownOf = (current: Control): string | string[] | null | undefined => {
      if (current.kind === "boolean") {
        const checked = current.controller.getChecked() as boolean | undefined;
        return checked === undefined ? undefined : String(checked);
      }
      const shown = current.controller.getValue() as string | string[] | number | null | undefined;
      return typeof shown === "number" ? String(shown) : shown;
    };

    const syncAnswers = () => {
      const { questions, value } = store.get();
      for (const question of questions) {
        const current = controls.get(question.id);
        // A secret is never written back: its text lives only in its field.
        if (!current || current.kind !== controlKind(question) || current.kind === "secret") continue;
        const answer = answerOf(value, question.id);
        // A controller reads `undefined` until its group or text box attaches it.
        const shown = shownOf(current);
        if (shown === undefined) continue;
        const text = typeof answer === "string" ? answer : "";
        switch (current.kind) {
          case "single":
            if (!sameAnswer(shown, text || null)) current.controller.setValue(text || null);
            break;
          case "multiple": {
            const next = Array.isArray(answer) ? answer : [];
            if (!sameAnswer(shown, next)) current.controller.setValue(next);
            break;
          }
          case "date":
            if (!sameAnswer(shown, text || null)) current.controller.setValue(text || null);
            break;
          case "number": {
            const next = toNumber(answer);
            if (!sameAnswer(shown, next === null ? null : String(next))) current.controller.setValue(next);
            break;
          }
          case "boolean":
            if (shown !== String(answer === "true")) current.controller.setChecked(answer === "true");
            break;
          default:
            if (shown !== text) current.controller.setValue(text);
        }
      }
    };
    store.subscribe(syncAnswers);
    let resync = 0;
    context.onDestroy(() => {
      if (resync) cancelAnimationFrame(resync);
    });

    const write = (
      questionId: string,
      answer: string | string[] | null,
      details: { reason: QuestionValueChangeReason; event?: Event },
    ) => {
      const { value } = store.get();
      if (sameAnswer(answerOf(value, questionId), answer)) return true;
      const next =
        answer === null
          ? Object.fromEntries(Object.entries(value).filter(([id]) => id !== questionId))
          : { ...value, [questionId]: answer };
      return change("value", next, details);
    };

    const editable = (questionId: string, kinds: Question["kind"][]) => {
      const state = store.get();
      const question = questionOf(state, questionId);
      return question && kinds.includes(question.kind) && isAnswering(state) && !isFrozen(state)
        ? question
        : undefined;
    };

    const choose = (
      question: Question,
      value: string,
      details: { reason: QuestionValueChangeReason; event?: Event },
    ) => {
      const answers = store.get().value;
      const next = applyAnswer(question, answers, value);
      return next !== answers && write(question.id, answerOf(next, question.id) ?? null, details);
    };

    // A controlled step arrives with the host's next options, so its prompt takes focus once the store shows it.
    let focusAfterStep: string | undefined;
    const focusPrompt = (id: string) =>
      queueMicrotask(() => {
        const current = store.get();
        if (isAnswering(current) && hasSteps(current) && isCurrent(current, id)) roving.focus(id);
      });
    store.subscribe(() => {
      if (focusAfterStep === undefined) return;
      const id = focusAfterStep;
      focusAfterStep = undefined;
      if (isCurrent(store.get(), id)) focusPrompt(id);
    });
    const moveStep = (step: number, reason: QuestionStepChangeReason) => {
      const id = store.get().questions[step]?.id;
      if (!change("step", step, { reason }) || id === undefined || !context.element("prompt", id)) return;
      if (store.get().step === step) focusPrompt(id);
      else focusAfterStep = id;
    };

    const callbackOf = (action: "submit" | "skip" | "cancel") => {
      const options = context.options();
      return action === "submit" ? options.onSubmit : action === "skip" ? options.onSkip : options.onCancel;
    };

    // Only a submission carries the secrets, read from this instance's own map at the moment it's sent, and a yes-or-no
    // question left as it showed, off, as `"false"`.
    const sent = (action: "submit" | "skip" | "cancel", value: Answers) => {
      if (action !== "submit") return value;
      const added: Answers = {};
      for (const question of store.get().questions) {
        const secret = question.kind === "secret" ? secrets.get(question.id) : undefined;
        if (secret) added[question.id] = secret;
        else if (question.kind === "boolean" && answerOf(value, question.id) === undefined)
          added[question.id] = "false";
      }
      return Object.keys(added).length > 0 ? { ...value, ...added } : value;
    };

    const run = (action: "submit" | "skip" | "cancel", event?: Event) => {
      const callback = callbackOf(action);
      const state = store.get();
      if (!callback || !isAnswering(state) || isFrozen(state)) return;
      if (action === "submit" && isBlocked(state)) return;
      const details = { source: actionSource(event, action === "cancel" ? "escape-key" : `${action}-press`) };
      const asked = reported;
      // Before the call, so a host that records the answers inside it clears the mark.
      store.set({ pressed: action, failed: false });
      void pending
        .run(() => callback(sent(action, state.value), details))
        ?.then((outcome) => {
          if (outcome === "stale") return;
          if (outcome === "done" && reported === asked) return store.set({ sent: true });
          store.set({ pressed: undefined, failed: outcome === "failed" });
          if (outcome === "failed") announce("Answers not sent", { priority: "polite" });
        });
    };

    const offered = (action: "submit" | "skip" | "cancel") => {
      const state = store.get();
      const able =
        action === "submit"
          ? state.canSubmit && !isBlocked(state)
          : action === "skip"
            ? state.canSkip
            : state.canCancel;
      return able && isAnswering(state) && !isFrozen(state);
    };

    const choiceStates = new Map<string, typeof choicesOf>();
    const textStates = new Map<string, typeof textOf>();
    const fieldStates = new Map<string, typeof fieldOf>();
    const summary = memo(
      (
        submitted: Answers | undefined,
        questions: Question[],
        attachments: QuestionSubmittedAttachments | undefined,
      ) => {
        const answered = hasSubmission(submitted, attachments, questions);
        return {
          outcome: answered ? "Answered" : "Skipped",
          items: (answered ? questions : noQuestions).map((question) => {
            const files = attachmentsOf(attachments, question.id);
            return {
              id: question.id,
              prompt: question.prompt,
              answer: answerText(question, submitted && answerOf(submitted, question.id), true),
              ...(files?.length ? { attachments: files } : {}),
            };
          }),
        };
      },
    );

    return {
      select: (questionId, value) => {
        const question = editable(questionId, ["single", "multiple"]);
        return !!question && choose(question, value, { reason: "imperative" });
      },
      setText: (questionId, text) => {
        const question = editable(questionId, ["text", "number", "boolean"]);
        if (!question || applyAnswer(question, noAnswers, text) === noAnswers) return false;
        return write(questionId, text, { reason: "imperative" });
      },
      get submit() {
        return offered("submit") ? () => run("submit") : undefined;
      },
      get skip() {
        return offered("skip") ? () => run("skip") : undefined;
      },
      get cancel() {
        return offered("cancel") ? () => run("cancel") : undefined;
      },
      getValue: () => store.get().value,
      setValue: (answers) => {
        const state = store.get();
        return (
          isAnswering(state) &&
          !isFrozen(state) &&
          change("value", withoutSecrets(state.questions, answers), { reason: "imperative" })
        );
      },
      getQuestions: () => store.get().questions,
      press: run,
      pressPrimary: (event) => {
        const state = store.get();
        if (!isAnswering(state) || isLocked(state)) return;
        if (hasNext(state)) {
          if (!primaryBlocked(state)) moveStep(state.step + 1, "next-press");
        } else if (state.disabled) {
          return;
        } else if (hasSteps(state) && state.canSubmit) {
          const invalid = firstInvalidStep(state);
          if (invalid >= 0 && invalid < state.step) moveStep(invalid, "next-press");
          else run("submit", event);
        } else run("submit", event);
      },
      previous: () => {
        const state = store.get();
        if (hasSteps(state) && state.step > 0 && isAnswering(state) && !isLocked(state))
          moveStep(state.step - 1, "back-press");
      },
      roving,
      pickDigit: (questionId, event) => {
        if (
          event.defaultPrevented ||
          event.isComposing ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          !/^[1-9]$/.test(event.key) ||
          !isCurrent(store.get(), questionId)
        )
          return;
        if (
          event
            .composedPath()
            .some(
              (target) =>
                target instanceof Element &&
                ((target as HTMLElement).isContentEditable ||
                  target.matches(
                    'textarea, select, input:not([type="radio"],[type="checkbox"]), [role="textbox"], [role="combobox"], [role="spinbutton"]',
                  )),
            )
        )
          return;
        const question = editable(questionId, ["single", "multiple"]);
        const option = question?.options?.[Number(event.key) - 1];
        if (!question || !option || isChoiceDisabled(option)) return;
        event.preventDefault();
        if (!event.repeat) choose(question, option.value, { reason: "input-change", event });
      },
      navigationState: (state) => ({
        progress: hasSteps(state) ? `Question ${state.step + 1} of ${state.questions.length}` : "",
        label: hasNext(state) ? "Next" : state.submitLabel,
      }),
      readAnswer: (questionId, event) => {
        const current = controls.get(questionId);
        if (!current) return;
        if (current.kind === "secret") {
          const secret = current.controller.getValue() ?? "";
          if (secret) secrets.set(questionId, secret);
          else secrets.delete(questionId);
          const length = [...secret].length;
          const { secretLengths } = store.get();
          if ((secretLengths[questionId] ?? 0) !== length)
            store.set({ secretLengths: { ...secretLengths, [questionId]: length } });
          return;
        }
        const answer =
          current.kind === "text" ? (event.target as HTMLTextAreaElement).value : shownOf(current);
        if (answer === undefined) return;
        if (current.kind === "single" || current.kind === "multiple") {
          const state = store.get();
          const previous = answerOf(state.value, questionId);
          const changedDisabled = questionOf(state, questionId)?.options?.some(({ value, disabled }) => {
            if (!disabled) return false;
            if (Array.isArray(answer)) {
              return answer.includes(value) !== (Array.isArray(previous) && previous.includes(value));
            }
            return answer === value && previous !== value;
          });
          if (changedDisabled) {
            syncAnswers();
            return;
          }
        }
        // A change the owner cancels is written back, and so is one a controlling owner didn't take by the next
        // frame: the groups and text boxes hold their own value.
        if (!write(questionId, answer, { reason: "input-change", event })) syncAnswers();
        else if (context.options().value !== undefined) {
          cancelAnimationFrame(resync);
          resync = requestAnimationFrame(syncAnswers);
        }
      },
      syncAnswers,
      choicesState: (questionId, state) => {
        const question = questionOf(state, questionId);
        if (!question || isTyped(question)) return undefined;
        let build = choiceStates.get(questionId);
        if (!build) {
          build = memo(choicesOf);
          choiceStates.set(questionId, build);
        }
        return build(
          control(question),
          question.options ?? noOptions,
          promptId(context.id, questionId),
          isFrozen(state),
        );
      },
      textState: (questionId, state) => {
        const question = questionOf(state, questionId);
        const current = question && control(question);
        if (current?.kind !== "text") return undefined;
        let build = textStates.get(questionId);
        if (!build) {
          build = memo(textOf);
          textStates.set(questionId, build);
        }
        return build(current, question?.placeholder, question?.prompt ?? "", isFrozen(state));
      },
      fieldState: (questionId, state) => {
        const question = questionOf(state, questionId);
        if (!fieldKind(question) || !question) return undefined;
        let build = fieldStates.get(questionId);
        if (!build) {
          build = memo(fieldOf);
          fieldStates.set(questionId, build);
        }
        return build(control(question), question, isFrozen(state));
      },
      errorText: (questionId, state) => errorOf(state, questionId),
      summaryState: (state) => summary(state.submitted, state.questions, state.submittedAttachments),
      previewState: (questionId, state) =>
        previewState(previewOf(questionOf(state, questionId), state.value)),
      recovery: createFocusRecovery({ fallback: () => context.element("summary") }),
      bindQuestion: (el, questionId) => {
        if (known.has(questionId)) return;
        known.add(questionId);
        if (!mounting) void enter(el, "fade-up", { motion: store.get().motion });
      },
      enterSummary: (el) => {
        if (!mounting) void enter(el, "fade", { motion: store.get().motion });
      },
      bindRoot: () => {
        const frame = requestAnimationFrame(() => {
          mounting = false;
        });
        return () => cancelAnimationFrame(frame);
      },
    };
  },
  slots: (slot) => ({
    root: slot<BaseSlotProps, { questions: Question[] }>({
      role: "form",
      state: (state) => rootState(state.questions),
      attrs: (state, { id }) => ({
        "aria-label": state.label,
        "aria-describedby": state.description && isAnswering(state) ? `${id}-description` : undefined,
        "aria-busy": isLocked(state) ? "true" : undefined,
        "data-state": isAnswering(state) ? undefined : "submitted",
        "data-disabled": state.disabled && isAnswering(state) ? "" : undefined,
        "data-motion": state.motion,
        // Spec §6: an agent's submit needs a person unless the host turns it off.
        "data-agent-confirm": state.agentConfirm ? "Sends answers for you" : undefined,
      }),
      // Enter on a choice submits the native form, or advances in step mode.
      // Escape dismisses the questions, MCP elicitation's `"cancel"`, unless a control inside used the key.
      on: {
        submit: (event, { api }) => {
          event.preventDefault();
          api.pressPrimary(event);
        },
        keydown: (event, { api }) => {
          if ((event as KeyboardEvent).key !== "Escape" || event.defaultPrevented || !api.cancel) return;
          event.preventDefault();
          api.press("cancel", event);
        },
      },
      bind: (_el, { api }) => api.bindRoot(),
    }),
    description: slot<BaseSlotProps, { label: string }>({
      present: (state) => state.description !== undefined && isAnswering(state),
      state: (state) => labelState(state.description ?? ""),
      attrs: (_state, { id }) => ({ id: `${id}-description` }),
    }),
    progress: slot<BaseSlotProps, { label: string }>({
      role: "status",
      present: (state) => hasSteps(state) && isAnswering(state),
      state: (state, { api }) => labelState(api.navigationState(state).progress),
    }),
    // A group named by its prompt, which a legend names natively in React but not as a custom element on web.
    item: slot<QuestionProps, { kind: Question["kind"] }>({
      role: "group",
      props: { value: "string" },
      selects: ownQuestion,
      present: (state, { key }) => isAnswering(state) && questionOf(state, key) !== undefined,
      state: (state, { key }) => ({ kind: questionOf(state, key)?.kind ?? "text" }),
      // Described by its own description and error, which name no control of UI SDK's own.
      attrs: (state, { id, key }) => {
        const question = questionOf(state, key);
        const error = errorOf(state, key);
        const described = [question?.description && hintId(id, key), error && errorId(id, key)].filter(
          Boolean,
        );
        return {
          "aria-labelledby": promptId(id, key),
          "aria-describedby": described.length > 0 ? described.join(" ") : undefined,
          "data-kind": question?.kind,
          "data-missing": missing(state).includes(key) ? "" : undefined,
          "data-invalid": error ? "" : undefined,
          hidden: isCurrent(state, key) ? undefined : "",
        };
      },
      bind: (el, part) => part.api.bindQuestion(el, part.key),
    }),
    prompt: slot<QuestionPartProps, { prompt: string; required: boolean }>({
      focus: "roving",
      props: fromQuestion,
      selects: ownQuestion,
      state: (state, { key }) => promptState(questionOf(state, key)),
      attrs: (state, part) => ({
        id: promptId(part.id, part.key),
        ...(hasSteps(state) ? { tabindex: part.api.roving.tabIndex(state, part) } : {}),
      }),
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
    "item-description": slot<QuestionPartProps, { label: string }>({
      props: fromQuestion,
      selects: ownQuestion,
      present: (state, { key }) => !!questionOf(state, key)?.description,
      state: (state, { key }) => labelState(questionOf(state, key)?.description ?? ""),
      attrs: (_state, { id, key }) => ({ id: hintId(id, key) }),
    }),
    choices: slot<QuestionPartProps, QuestionChoicesState | Record<never, never>>({
      props: fromQuestion,
      selects: ownQuestion,
      present: (state, { key }) => {
        const question = questionOf(state, key);
        return question !== undefined && !isTyped(question);
      },
      state: (state, { key, api }) => api.choicesState(key, state) ?? noState,
      // UI SDK's radios and checkboxes fire a native `change` that bubbles, as native ones do.
      on: {
        change: (event, { key, api }) => api.readAnswer(key, event),
        keydown: (event, { key, api }) => api.pickDigit(key, event as KeyboardEvent),
      },
      bind: (_el, { api }) => api.syncAnswers(),
    }),
    text: slot<QuestionPartProps, QuestionTextState | Record<never, never>>({
      props: fromQuestion,
      selects: ownQuestion,
      present: (state, { key }) => {
        const question = questionOf(state, key);
        return question !== undefined && controlKind(question) === "text";
      },
      state: (state, { key, api }) => api.textState(key, state) ?? noState,
      on: { input: (event, { key, api }) => api.readAnswer(key, event) },
      bind: (_el, { api }) => api.syncAnswers(),
    }),
    // UI SDK's fields fire native `input` and `change` events that bubble, as native ones do.
    field: slot<QuestionPartProps, QuestionFieldState | Record<never, never>>({
      props: fromQuestion,
      selects: ownQuestion,
      present: (state, { key }) => fieldKind(questionOf(state, key)) !== undefined,
      state: (state, { key, api }) => api.fieldState(key, state) ?? noState,
      attrs: (state, { key }) => ({ "data-kind": fieldKind(questionOf(state, key)) }),
      on: {
        input: (event, { key, api }) => api.readAnswer(key, event),
        change: (event, { key, api }) => api.readAnswer(key, event),
      },
      bind: (_el, { api }) => api.syncAnswers(),
    }),
    "item-error": slot<QuestionPartProps, { label: string }>({
      props: fromQuestion,
      selects: ownQuestion,
      present: (state, { key }) => errorOf(state, key) !== undefined,
      state: (state, { key }) => labelState(errorOf(state, key) ?? ""),
      attrs: (_state, { id, key }) => ({ id: errorId(id, key) }),
    }),
    actions: slot({ present: isAnswering }),
    back: slot({
      role: "button",
      focus: "native",
      present: (state) => hasSteps(state) && isAnswering(state),
      press: ({ api }) => api.previous(),
      attrs: (state) => ({
        type: "button",
        "data-kind-button": "secondary",
        "aria-disabled": isLocked(state) || state.step === 0 ? "true" : undefined,
      }),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    submit: slot<BaseSlotProps, { label: string }>({
      role: "button",
      focus: "native",
      present: (state) => (state.canSubmit || hasNext(state)) && isAnswering(state),
      press: ({ api }, event) => api.pressPrimary(event),
      state: (state, { api }) => labelState(api.navigationState(state).label),
      attrs: (state) => ({
        type: "button",
        "data-kind-button": "primary",
        "aria-disabled": isLocked(state) || primaryBlocked(state) ? "true" : undefined,
        "data-pending": state.pressed === "submit" ? "" : undefined,
      }),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    skip: slot<BaseSlotProps, { label: string }>({
      role: "button",
      focus: "native",
      present: (state) => state.canSkip && isAnswering(state),
      press: ({ api }, event) => api.press("skip", event),
      state: (state) => labelState(state.skipLabel),
      attrs: (state) => ({
        type: "button",
        "data-kind-button": "secondary",
        "aria-disabled": isFrozen(state) ? "true" : undefined,
        "data-pending": state.pressed === "skip" ? "" : undefined,
      }),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    // In the actions row with the error, one at a time, so neither moves anything.
    status: slot<BaseSlotProps, { label: string }>({
      present: (state) => isLocked(state) && isAnswering(state),
      state: (state) =>
        labelState(
          state.pressed === "skip"
            ? "Skipping"
            : state.pressed === "cancel"
              ? "Dismissing"
              : "Sending answers",
        ),
    }),
    "status-icon": slot({
      attrs: (state) => ({
        "aria-hidden": "true",
        "data-status-mark": "",
        "data-status": "running",
        "data-motion": state.motion,
      }),
    }),
    error: slot({
      present: (state) => state.failed && !isLocked(state) && isAnswering(state),
    }),
    // In the actions row, saying why no one can answer.
    note: slot<BaseSlotProps, { label: string }>({
      present: (state) => state.disabled && Boolean(state.disabledReason) && isAnswering(state),
      state: (state) => labelState(state.disabledReason ?? ""),
    }),
    // Under the options, the chosen option's preview, as written.
    preview: slot<QuestionPartProps, QuestionPreviewState>({
      props: fromQuestion,
      selects: ownQuestion,
      present: (state, { key }) => previewOf(questionOf(state, key), state.value) !== undefined,
      state: (state, { key, api }) => api.previewState(key, state),
    }),
    // Takes the form's place. A Tab stop, so focus has somewhere to go when Submit leaves.
    summary: slot<BaseSlotProps, { outcome: string; items: QuestionSummaryItem[] }>({
      focus: "tab-stop",
      present: (state) => !isAnswering(state),
      state: (state, { api }) => api.summaryState(state),
      attrs: () => ({ tabindex: "0" }),
      bind: (el, { api }) => api.enterSummary(el),
    }),
    // In the summary, after its outcome: who answered and when.
    byline: slot<BaseSlotProps, { text: string; at: string | undefined }>({
      present: (state) => state.byline !== "" && !isAnswering(state),
      state: (state) => ({ text: state.byline, at: state.answeredAt }),
    }),
    "summary-icon": slot({
      attrs: (state) => ({
        "aria-hidden": "true",
        "data-status-mark": "",
        "data-status": hasSubmission(state.submitted, state.submittedAttachments, state.questions)
          ? "complete"
          : "skipped",
        "data-motion": state.motion,
      }),
    }),
  }),
  // Questions are listed by prompt, so an agent can name one to `select` or `setText`, and an unknown one is refused.
  agent: {
    actions: ["select", "setText", "submit", "skip", "cancel"],
    items: (api: QuestionApi) =>
      api.getQuestions().map((question) => ({ value: question.id, label: question.prompt })),
    closed: true,
  },
});
