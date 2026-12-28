import type { Question as QuestionData } from "@kind-ui/agent-ui";
import {
  type QuestionChoicesState,
  type QuestionFieldState,
  type QuestionSummaryItem,
  type QuestionTextState,
  questionPrimitive,
} from "@kind-ui/agent-ui/core";
import { DateInput } from "@ui-sdk/vue/date-input";
import { Input } from "@ui-sdk/vue/input";
import { NumberInput, NumberInputControl, NumberInputGroup } from "@ui-sdk/vue/number-input";
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/vue/password-input";
import { createParts } from "@ui-sdk/vue/primitive";
import { type Component, defineComponent, h, type Slot, type VNodeChild } from "vue";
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

// A part whose default slot falls back to `fallback`, as React's default `children` do.
const withDefault = <State, Part extends Component = Component>(
  part: Part,
  name: string,
  fallback: (scope: { state: State }) => VNodeChild,
): Part =>
  defineComponent({
    name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => h(part as Component, attrs, { ...slots, default: slots.default ?? (fallback as Slot) });
    },
  }) as unknown as Part;

// The mark shows only while the button's call is pending (controls.css).
const withPendingMark = ({ state }: { state: { label: string } }) => [
  h("span", {
    "data-kind-pending-mark": "",
    "data-status-mark": "",
    "data-status": "running",
    "aria-hidden": "true",
  }),
  state.label,
];

// Lucide's check, as the status mark draws it.
const check = () =>
  h(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "3.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    },
    [h("path", { d: "M20 6 9 17l-5-5" })],
  );

export const QuestionActions = parts.Actions;
export const QuestionBack = parts.Back;
export const QuestionStatusIcon = parts.StatusIcon;
export const QuestionSummaryIcon = parts.SummaryIcon;

export const QuestionProgress = withDefault<{ label: string }>(
  parts.Progress,
  "QuestionProgress",
  ({ state }) => state.label,
);

/** The question's prompt, marked "Required" when it is, unless you fill the slot. */
export const QuestionPrompt = withDefault<{ prompt: string; required: boolean }>(
  parts.Prompt,
  "QuestionPrompt",
  ({ state }) => [
    state.prompt,
    state.required ? [" ", h("span", { "data-question-required": "" }, "Required")] : null,
  ],
);

/** The question's `description`, unless you fill the slot. Rendered only while it has one. */
export const QuestionItemDescription = withDefault<{ label: string }>(
  parts.ItemDescription,
  "QuestionItemDescription",
  ({ state }) => state.label,
);

/** Why the answer doesn't fit, like "Enter an email address", unless you fill the slot. Rendered only then. */
export const QuestionItemError = withDefault<{ label: string }>(
  parts.ItemError,
  "QuestionItemError",
  ({ state }) => state.label,
);

/** A radio group for a single choice or a checkbox group for a multiple one, unless you fill the slot. */
export const QuestionChoices = withDefault<QuestionChoicesState | { kind?: undefined }>(
  parts.Choices,
  "QuestionChoices",
  ({ state }) => {
    // The slot's state proxy answers reads but not `in`.
    if (!state.kind) return null;
    const options = () =>
      state.options.map((option, index) =>
        h("label", { key: option.value, "data-question-option": "" }, [
          state.kind === "single"
            ? h(KindRadio, { value: option.value, disabled: option.disabled }, () => h(KindRadioIndicator))
            : h(KindCheckbox, { value: option.value, disabled: option.disabled }, () =>
                h(KindCheckboxIndicator, null, check),
              ),
          h("span", { "data-question-option-text": "" }, [
            h("span", option.label),
            option.description
              ? h("span", { "data-question-option-description": "" }, option.description)
              : null,
            option.disabledReason
              ? h("span", { "data-question-option-description": "" }, option.disabledReason)
              : null,
          ]),
          index < 9 ? h("span", { "aria-hidden": "true", "data-question-digit": "" }, index + 1) : null,
        ]),
      );
    return state.kind === "single"
      ? h(
          KindRadioGroup,
          {
            "aria-labelledby": state.labelledBy,
            "data-agent-hidden": state.agentHidden,
            controller: state.controller,
            defaultValue: state.defaultValue,
            readOnly: state.readOnly,
          },
          options,
        )
      : h(
          KindCheckboxGroup,
          {
            "data-agent-hidden": state.agentHidden,
            controller: state.controller,
            defaultValue: state.defaultValue,
            readOnly: state.readOnly,
          },
          options,
        );
  },
);

/** A text box for a text question, unless you fill the slot. Enter adds a line; it never submits. */
export const QuestionText = withDefault<QuestionTextState | { controller?: undefined }>(
  parts.Text,
  "QuestionText",
  ({ state }) =>
    state.controller
      ? h(KindTextarea, {
          controller: state.controller,
          defaultValue: state.defaultValue,
          readOnly: state.readOnly,
          placeholder: state.placeholder,
          "aria-label": state.label,
          rows: 3,
        })
      : null,
);

/**
 * A typed answer's control, unless you fill the slot: an Input for an email, URL, date and time or decimal number, a
 * Date Input, a Number Input for a whole number, a Switch for yes or no, and a Password Input with its reveal button
 * for a secret.
 */
export const QuestionField = withDefault<QuestionFieldState | { kind?: undefined }>(
  parts.Field,
  "QuestionField",
  ({ state }) => {
    if (!state.kind) return null;
    const { label, readOnly } = state;
    switch (state.kind) {
      case "input":
        return h(Input, {
          controller: state.controller,
          defaultValue: state.defaultValue,
          type: state.type,
          inputmode: state.inputMode,
          placeholder: state.placeholder,
          readOnly,
          "aria-label": label,
        });
      case "date":
        return h(DateInput, {
          controller: state.controller,
          defaultValue: state.defaultValue,
          readOnly,
          "aria-label": label,
        });
      case "number":
        return h(
          NumberInput,
          {
            controller: state.controller,
            defaultValue: state.defaultValue,
            min: state.min,
            max: state.max,
            readOnly,
          },
          () =>
            h(NumberInputGroup, null, () =>
              h(NumberInputControl, { placeholder: state.placeholder, "aria-label": label }),
            ),
        );
      case "boolean":
        return h(
          KindSwitch,
          {
            controller: state.controller,
            defaultChecked: state.defaultChecked,
            readOnly,
            "aria-label": label,
          },
          () => h(KindSwitchThumb),
        );
      default:
        // Hidden from agents, so only a person types a secret: its own `setValue` would bypass Question's.
        return h(
          PasswordInput,
          { controller: state.controller, readOnly, autoComplete: "off", "data-agent-hidden": "" },
          () => [
            h(PasswordInputControl, { placeholder: state.placeholder, "aria-label": label }),
            h(PasswordInputToggle, { "aria-label": "Show secret" }),
          ],
        );
    }
  },
);

/** Calls `onSubmit`. Reads the `submitLabel` unless you fill the slot. Rendered only while `onSubmit` is set. */
export const QuestionSubmit = withDefault(parts.Submit, "QuestionSubmit", withPendingMark);

/** Calls `onSkip`. Reads the `skipLabel` unless you fill the slot. Rendered only while `onSkip` is set. */
export const QuestionSkip = withDefault(parts.Skip, "QuestionSkip", withPendingMark);

/**
 * "Sending answers" or "Skipping" while the host has them, unless you fill the slot. The pressed button holds the
 * running mark, so the words stand alone.
 */
export const QuestionStatus = withDefault<{ label: string }>(
  parts.Status,
  "QuestionStatus",
  ({ state }) => state.label,
);

/** "Answers not sent. Try again." after a submission fails, unless you fill the slot. */
export const QuestionError = withDefault(parts.Error, "QuestionError", () => "Answers not sent. Try again.");

/** The `disabledReason`, unless you fill the slot. Rendered in the actions row while `disabled`. */
export const QuestionNote = withDefault<{ label: string }>(
  parts.Note,
  "QuestionNote",
  ({ state }) => state.label,
);

/** The chosen option's `preview` as written, unless you fill the slot. Rendered once a chosen option has one. */
export const QuestionPreview = withDefault<{ text: string }>(
  parts.Preview,
  "QuestionPreview",
  ({ state }) => state.text,
);

/** Who answered and when, from `answeredBy` and `answeredAt`, unless you fill the slot. */
export const QuestionByline = withDefault<{ text: string; at: string | undefined }>(
  parts.Byline,
  "QuestionByline",
  ({ state }) => (state.at ? h("time", { dateTime: state.at }, state.text) : state.text),
);

/** "Answered" with each question and its answer, or "Skipped", then who answered and when, unless you fill the slot. */
export const QuestionSummary = withDefault<{ outcome: string; items: QuestionSummaryItem[] }>(
  parts.Summary,
  "QuestionSummary",
  ({ state }) => [
    h("span", { "data-question-outcome": "" }, [h(QuestionSummaryIcon), state.outcome, h(QuestionByline)]),
    state.items.length > 0
      ? h(
          "dl",
          state.items.map((item) =>
            h("div", { key: item.id }, [
              h("dt", item.prompt),
              item.answer !== undefined || !item.attachments?.length
                ? h(
                    "dd",
                    { "data-empty": item.answer === undefined ? "" : undefined },
                    item.answer ?? "No answer",
                  )
                : null,
              item.attachments?.length ? h("dd", item.attachments.map(({ name }) => name).join("\n")) : null,
            ]),
          ),
        )
      : null,
  ],
);

const itemParts = () => [
  h(QuestionPrompt),
  h(QuestionItemDescription),
  h(QuestionChoices),
  h(QuestionPreview),
  h(QuestionText),
  h(QuestionField),
  h(QuestionItemError),
];

/**
 * The question whose `id` is `value`. Without a default slot, it shows its prompt, its description, its choices, text
 * box or field, and why its answer doesn't fit.
 */
export const QuestionItem = withDefault(parts.Item, "QuestionItem", itemParts);

/** The `description` above the questions, unless you fill the slot. Rendered only while it's set. */
export const QuestionDescription = withDefault<{ label: string }>(
  parts.Description,
  "QuestionDescription",
  ({ state }) => state.label,
);

const defaultParts = ({ state }: { state: { questions: QuestionData[] } }) => [
  h(QuestionDescription),
  h(QuestionProgress),
  ...state.questions.map((question) => h(QuestionItem, { key: question.id, value: question.id })),
  h(QuestionActions, null, () => [
    h(QuestionBack, null, () => "Back"),
    h(QuestionSubmit),
    h(QuestionSkip),
    h(QuestionStatus),
    h(QuestionError),
    h(QuestionNote),
  ]),
  h(QuestionSummary),
];

/**
 * One question or several in one form, each a fieldset, with Submit and Skip, then the recorded answers in the form's
 * place. A default slot replaces the default parts.
 */
export const Question = withDefault(parts.Root, "Question", defaultParts);
