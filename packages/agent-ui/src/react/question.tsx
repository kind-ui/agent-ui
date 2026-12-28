"use client";

import { type QuestionFieldState, questionPrimitive } from "@kind-ui/agent-ui/core";
import { DateInput } from "@ui-sdk/react/date-input";
import { Input } from "@ui-sdk/react/input";
import { NumberInput, NumberInputControl, NumberInputGroup } from "@ui-sdk/react/number-input";
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/react/password-input";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps } from "react";
import { KindCheckbox, KindCheckboxGroup, KindCheckboxIndicator } from "./internal/checkbox.js";
import { KindRadio, KindRadioGroup, KindRadioIndicator } from "./internal/radio.js";
import { KindSwitch, KindSwitchThumb } from "./internal/switch.js";
import { KindTextarea } from "./internal/textarea.js";

const parts = createParts(questionPrimitive, {
  root: "form",
  description: "p",
  progress: "p",
  item: "fieldset",
  prompt: "legend",
  "item-description": "p",
  choices: "div",
  text: "div",
  field: "div",
  "item-error": "p",
  actions: "div",
  back: "button",
  submit: "button",
  skip: "button",
  status: "span",
  "status-icon": "span",
  error: "span",
  summary: "div",
  "summary-icon": "span",
  byline: "span",
  note: "span",
  preview: "div",
});

export type QuestionProps = ComponentProps<typeof parts.Root>;

/**
 * One question or several in one form, each a fieldset, with Submit and Skip, then the recorded answers in the form's
 * place. Any `children` replace the default parts.
 */
export function Question({ children = DEFAULT_PARTS, ...props }: QuestionProps) {
  return <parts.Root {...props}>{children}</parts.Root>;
}

export const QuestionActions = parts.Actions;
export const QuestionBack = parts.Back;
export const QuestionStatusIcon = parts.StatusIcon;
export const QuestionSummaryIcon = parts.SummaryIcon;
const DEFAULT_QUESTION_PROGRESS_CHILDREN: ComponentProps<typeof parts.Progress>["children"] = ({ label }) =>
  label;

export function QuestionProgress({
  children = DEFAULT_QUESTION_PROGRESS_CHILDREN,
  ...props
}: ComponentProps<typeof parts.Progress>) {
  return <parts.Progress {...props}>{children}</parts.Progress>;
}

export type QuestionItemProps = ComponentProps<typeof parts.Item>;

export type QuestionDescriptionProps = ComponentProps<typeof parts.Description>;
const DEFAULT_QUESTION_DESCRIPTION_CHILDREN: QuestionDescriptionProps["children"] = ({ label }) => label;

/** The `description` above the questions, unless you pass children. Rendered only while it's set. */
export function QuestionDescription({
  children = DEFAULT_QUESTION_DESCRIPTION_CHILDREN,
  ...props
}: QuestionDescriptionProps) {
  return <parts.Description {...props}>{children}</parts.Description>;
}

/**
 * The question whose `id` is `value`. Without children, it shows its prompt, its description, its choices, text box
 * or field, and why its answer doesn't fit.
 */
export function QuestionItem({ children = DEFAULT_ITEM_PARTS, ...props }: QuestionItemProps) {
  return <parts.Item {...props}>{children}</parts.Item>;
}

export type QuestionPromptProps = ComponentProps<typeof parts.Prompt>;
const DEFAULT_QUESTION_PROMPT_CHILDREN: QuestionPromptProps["children"] = ({ prompt, required }) => (
  <>
    {prompt}
    {required ? (
      <>
        {" "}
        <span data-question-required="">Required</span>
      </>
    ) : null}
  </>
);

/** The question's prompt, marked "Required" when it is, unless you pass children. */
export function QuestionPrompt({
  children = DEFAULT_QUESTION_PROMPT_CHILDREN,
  ...props
}: QuestionPromptProps) {
  return <parts.Prompt {...props}>{children}</parts.Prompt>;
}

export type QuestionItemDescriptionProps = ComponentProps<typeof parts.ItemDescription>;
const DEFAULT_QUESTION_ITEM_DESCRIPTION_CHILDREN: QuestionItemDescriptionProps["children"] = ({ label }) =>
  label;

/** The question's `description`, unless you pass children. Rendered only while it has one. */
export function QuestionItemDescription({
  children = DEFAULT_QUESTION_ITEM_DESCRIPTION_CHILDREN,
  ...props
}: QuestionItemDescriptionProps) {
  return <parts.ItemDescription {...props}>{children}</parts.ItemDescription>;
}

export type QuestionItemErrorProps = ComponentProps<typeof parts.ItemError>;
const DEFAULT_QUESTION_ITEM_ERROR_CHILDREN: QuestionItemErrorProps["children"] = ({ label }) => label;

/** Why the answer doesn't fit, like "Enter an email address", unless you pass children. Rendered only then. */
export function QuestionItemError({
  children = DEFAULT_QUESTION_ITEM_ERROR_CHILDREN,
  ...props
}: QuestionItemErrorProps) {
  return <parts.ItemError {...props}>{children}</parts.ItemError>;
}

export type QuestionChoicesProps = ComponentProps<typeof parts.Choices>;
const DEFAULT_QUESTION_CHOICES_CHILDREN: QuestionChoicesProps["children"] = (state) => {
  if (!("kind" in state)) return null;
  const options = state.options.map((option, index) => (
    // biome-ignore lint/a11y/noLabelWithoutControl: the label wraps UI SDK's radio or checkbox, which it names.
    <label key={option.value} data-question-option="">
      {state.kind === "single" ? (
        <KindRadio value={option.value} disabled={option.disabled ?? false}>
          <KindRadioIndicator />
        </KindRadio>
      ) : (
        <KindCheckbox value={option.value} disabled={option.disabled ?? false}>
          <KindCheckboxIndicator>{CHECK}</KindCheckboxIndicator>
        </KindCheckbox>
      )}
      <span data-question-option-text="">
        <span>{option.label}</span>
        {option.description ? <span data-question-option-description="">{option.description}</span> : null}
        {option.disabledReason ? (
          <span data-question-option-description="">{option.disabledReason}</span>
        ) : null}
      </span>
      {index < 9 && (
        <span aria-hidden="true" data-question-digit="">
          {index + 1}
        </span>
      )}
    </label>
  ));
  return state.kind === "single" ? (
    <KindRadioGroup
      aria-labelledby={state.labelledBy}
      data-agent-hidden={state.agentHidden}
      controller={state.controller}
      defaultValue={state.defaultValue}
      readOnly={state.readOnly}
    >
      {options}
    </KindRadioGroup>
  ) : (
    <KindCheckboxGroup
      data-agent-hidden={state.agentHidden}
      controller={state.controller}
      defaultValue={state.defaultValue}
      readOnly={state.readOnly}
    >
      {options}
    </KindCheckboxGroup>
  );
};

/** A radio group for a single choice or a checkbox group for a multiple one, unless you pass children. */
export function QuestionChoices({
  children = DEFAULT_QUESTION_CHOICES_CHILDREN,
  ...props
}: QuestionChoicesProps) {
  return <parts.Choices {...props}>{children}</parts.Choices>;
}

export type QuestionTextProps = ComponentProps<typeof parts.Text>;
const DEFAULT_QUESTION_TEXT_CHILDREN: QuestionTextProps["children"] = (state) =>
  "controller" in state ? (
    <KindTextarea
      controller={state.controller}
      defaultValue={state.defaultValue}
      readOnly={state.readOnly}
      placeholder={state.placeholder}
      aria-label={state.label}
      rows={3}
    />
  ) : null;

/** A text box for a text question, unless you pass children. Enter adds a line; it never submits. */
export function QuestionText({ children = DEFAULT_QUESTION_TEXT_CHILDREN, ...props }: QuestionTextProps) {
  return <parts.Text {...props}>{children}</parts.Text>;
}

export type QuestionFieldProps = ComponentProps<typeof parts.Field>;

/**
 * A typed answer's control, unless you pass children: an Input for an email, URL, date and time or decimal number, a
 * Date Input, a Number Input for a whole number, a Switch for yes or no, and a Password Input with its reveal button
 * for a secret.
 */
export function QuestionField({ children = fieldControl, ...props }: QuestionFieldProps) {
  return <parts.Field {...props}>{children}</parts.Field>;
}

function fieldControl(state: QuestionFieldState | Record<never, never>) {
  if (!("kind" in state)) return null;
  const { label, readOnly } = state;
  switch (state.kind) {
    case "input":
      return (
        <Input
          controller={state.controller}
          defaultValue={state.defaultValue}
          type={state.type}
          inputMode={state.inputMode}
          placeholder={state.placeholder}
          readOnly={readOnly}
          aria-label={label}
        />
      );
    case "date":
      return (
        <DateInput
          controller={state.controller}
          defaultValue={state.defaultValue}
          readOnly={readOnly}
          aria-label={label}
        />
      );
    case "number":
      return (
        <NumberInput
          controller={state.controller}
          defaultValue={state.defaultValue}
          {...(state.min !== undefined ? { min: state.min } : {})}
          {...(state.max !== undefined ? { max: state.max } : {})}
          readOnly={readOnly}
        >
          <NumberInputGroup>
            <NumberInputControl placeholder={state.placeholder} aria-label={label} />
          </NumberInputGroup>
        </NumberInput>
      );
    case "boolean":
      return (
        <KindSwitch
          controller={state.controller}
          defaultChecked={state.defaultChecked}
          readOnly={readOnly}
          aria-label={label}
        >
          <KindSwitchThumb />
        </KindSwitch>
      );
    default:
      return (
        // Hidden from agents, so only a person types a secret: its own `setValue` would bypass Question's.
        <PasswordInput
          controller={state.controller}
          readOnly={readOnly}
          autoComplete="off"
          data-agent-hidden=""
        >
          <PasswordInputControl placeholder={state.placeholder} aria-label={label} />
          <PasswordInputToggle aria-label="Show secret" />
        </PasswordInput>
      );
  }
}

export type QuestionSubmitProps = ComponentProps<typeof parts.Submit>;

/** Calls `onSubmit`. Reads the `submitLabel` unless you pass children. Rendered only while `onSubmit` is set. */
export function QuestionSubmit({ children = withPendingMark, ...props }: QuestionSubmitProps) {
  return <parts.Submit {...props}>{children}</parts.Submit>;
}

export type QuestionSkipProps = ComponentProps<typeof parts.Skip>;

/** Calls `onSkip`. Reads the `skipLabel` unless you pass children. Rendered only while `onSkip` is set. */
export function QuestionSkip({ children = withPendingMark, ...props }: QuestionSkipProps) {
  return <parts.Skip {...props}>{children}</parts.Skip>;
}

export type QuestionStatusProps = ComponentProps<typeof parts.Status>;
const DEFAULT_QUESTION_STATUS_CHILDREN: QuestionStatusProps["children"] = ({ label }) => label;

/**
 * "Sending answers" or "Skipping" while the host has them, unless you pass children. The pressed button holds the
 * running mark, so the words stand alone.
 */
export function QuestionStatus({
  children = DEFAULT_QUESTION_STATUS_CHILDREN,
  ...props
}: QuestionStatusProps) {
  return <parts.Status {...props}>{children}</parts.Status>;
}

export type QuestionErrorProps = ComponentProps<typeof parts.Error>;

/** "Answers not sent. Try again." after a submission fails, unless you pass children. */
export function QuestionError({ children = "Answers not sent. Try again.", ...props }: QuestionErrorProps) {
  return <parts.Error {...props}>{children}</parts.Error>;
}

export type QuestionNoteProps = ComponentProps<typeof parts.Note>;
const DEFAULT_QUESTION_NOTE_CHILDREN: QuestionNoteProps["children"] = ({ label }) => label;

/** The `disabledReason`, unless you pass children. Rendered in the actions row while `disabled`. */
export function QuestionNote({ children = DEFAULT_QUESTION_NOTE_CHILDREN, ...props }: QuestionNoteProps) {
  return <parts.Note {...props}>{children}</parts.Note>;
}

export type QuestionPreviewProps = ComponentProps<typeof parts.Preview>;
const DEFAULT_QUESTION_PREVIEW_CHILDREN: QuestionPreviewProps["children"] = ({ text }) => text;

/** The chosen option's `preview` as written, unless you pass children. Rendered once a chosen option has one. */
export function QuestionPreview({
  children = DEFAULT_QUESTION_PREVIEW_CHILDREN,
  ...props
}: QuestionPreviewProps) {
  return <parts.Preview {...props}>{children}</parts.Preview>;
}

export type QuestionBylineProps = ComponentProps<typeof parts.Byline>;
const DEFAULT_QUESTION_BYLINE_CHILDREN: QuestionBylineProps["children"] = ({ text, at }) =>
  at ? <time dateTime={at}>{text}</time> : text;

/** Who answered and when, from `answeredBy` and `answeredAt`, unless you pass children. */
export function QuestionByline({
  children = DEFAULT_QUESTION_BYLINE_CHILDREN,
  ...props
}: QuestionBylineProps) {
  return <parts.Byline {...props}>{children}</parts.Byline>;
}

export type QuestionSummaryProps = ComponentProps<typeof parts.Summary>;
const DEFAULT_QUESTION_SUMMARY_CHILDREN: QuestionSummaryProps["children"] = ({ outcome, items }) => (
  <>
    <span data-question-outcome="">
      <QuestionSummaryIcon />
      {outcome}
      <QuestionByline />
    </span>
    {items.length > 0 ? (
      <dl>
        {items.map((item) => (
          <div key={item.id}>
            <dt>{item.prompt}</dt>
            {(item.answer !== undefined || !item.attachments?.length) && (
              <dd data-empty={item.answer === undefined ? "" : undefined}>{item.answer ?? "No answer"}</dd>
            )}
            {item.attachments?.length ? <dd>{item.attachments.map(({ name }) => name).join("\n")}</dd> : null}
          </div>
        ))}
      </dl>
    ) : null}
  </>
);

/** "Answered" with each question and its answer, or "Skipped", then who answered and when, unless you pass children. */
export function QuestionSummary({
  children = DEFAULT_QUESTION_SUMMARY_CHILDREN,
  ...props
}: QuestionSummaryProps) {
  return <parts.Summary {...props}>{children}</parts.Summary>;
}

// The mark shows only while the button's call is pending (controls.css).
const withPendingMark = ({ label }: { label: string }) => (
  <>
    <span data-kind-pending-mark="" data-status-mark="" data-status="running" aria-hidden="true" />
    {label}
  </>
);

// Lucide's check, as the status mark draws it.
const CHECK = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

// Shared, so an update to the answers doesn't render the default parts' wrappers again.
const DEFAULT_ITEM_PARTS = (
  <>
    <QuestionPrompt />
    <QuestionItemDescription />
    <QuestionChoices />
    <QuestionPreview />
    <QuestionText />
    <QuestionField />
    <QuestionItemError />
  </>
);

const ACTIONS = (
  <QuestionActions>
    <QuestionBack>Back</QuestionBack>
    <QuestionSubmit />
    <QuestionSkip />
    <QuestionStatus />
    <QuestionError />
    <QuestionNote />
  </QuestionActions>
);

const DEFAULT_PARTS: QuestionProps["children"] = ({ questions }) => (
  <>
    <QuestionDescription />
    <QuestionProgress />
    {questions.map((question) => (
      <QuestionItem key={question.id} value={question.id} />
    ))}
    {ACTIONS}
    <QuestionSummary />
  </>
);
