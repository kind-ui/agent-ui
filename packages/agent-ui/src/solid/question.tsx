import {
  type QuestionChoicesState,
  type QuestionFieldState,
  type QuestionTextState,
  questionPrimitive,
} from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { DateInput } from "@ui-sdk/solid/date-input";
import { Input } from "@ui-sdk/solid/input";
import { NumberInput, NumberInputControl, NumberInputGroup } from "@ui-sdk/solid/number-input";
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/solid/password-input";
import { createParts } from "@ui-sdk/solid/primitive";
import { For, Match, omit, Show, Switch } from "solid-js";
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

type Single = Extract<QuestionChoicesState, { kind: "single" }>;
type Multiple = Extract<QuestionChoicesState, { kind: "multiple" }>;
type Field<Kind extends QuestionFieldState["kind"]> = Extract<QuestionFieldState, { kind: Kind }>;

export type QuestionProps = ComponentProps<typeof parts.Root>;

/**
 * One question or several in one form, each a fieldset, with Submit and Skip, then the recorded answers in the form's
 * place. Any `children` replace the default parts.
 */
export function Question(props: QuestionProps) {
  return (
    <parts.Root {...omit(props, "children")}>
      {props.children ??
        ((state: { questions: { id: string }[] }) => (
          <>
            <QuestionDescription />
            <QuestionProgress />
            <For each={state.questions} keyed={(question) => question.id}>
              {(question) => <QuestionItem value={question().id} />}
            </For>
            <QuestionActions>
              <QuestionBack>Back</QuestionBack>
              <QuestionSubmit />
              <QuestionSkip />
              <QuestionStatus />
              <QuestionError />
              <QuestionNote />
            </QuestionActions>
            <QuestionSummary />
          </>
        ))}
    </parts.Root>
  );
}

export const QuestionActions = parts.Actions;
export const QuestionBack = parts.Back;
export const QuestionStatusIcon = parts.StatusIcon;
export const QuestionSummaryIcon = parts.SummaryIcon;

export function QuestionProgress(props: ComponentProps<typeof parts.Progress>) {
  return <parts.Progress {...omit(props, "children")}>{props.children ?? textLabel}</parts.Progress>;
}

export type QuestionDescriptionProps = ComponentProps<typeof parts.Description>;

/** The `description` above the questions, unless you pass children. Rendered only while it's set. */
export function QuestionDescription(props: QuestionDescriptionProps) {
  return <parts.Description {...omit(props, "children")}>{props.children ?? textLabel}</parts.Description>;
}

export type QuestionItemProps = ComponentProps<typeof parts.Item>;

/**
 * The question whose `id` is `value`. Without children, it shows its prompt, its description, its choices, text box
 * or field, and why its answer doesn't fit.
 */
export function QuestionItem(props: QuestionItemProps) {
  return (
    <parts.Item {...omit(props, "children")}>
      {props.children ?? (
        <>
          <QuestionPrompt />
          <QuestionItemDescription />
          <QuestionChoices />
          <QuestionPreview />
          <QuestionText />
          <QuestionField />
          <QuestionItemError />
        </>
      )}
    </parts.Item>
  );
}

export type QuestionPromptProps = ComponentProps<typeof parts.Prompt>;

/** The question's prompt, marked "Required" when it is, unless you pass children. */
export function QuestionPrompt(props: QuestionPromptProps) {
  return (
    <parts.Prompt {...omit(props, "children")}>
      {props.children ??
        ((state: { prompt: string; required: boolean }) => (
          <>
            {state.prompt}
            <Show when={state.required}>
              {" "}
              <span data-question-required="">Required</span>
            </Show>
          </>
        ))}
    </parts.Prompt>
  );
}

export type QuestionItemDescriptionProps = ComponentProps<typeof parts.ItemDescription>;

/** The question's `description`, unless you pass children. Rendered only while it has one. */
export function QuestionItemDescription(props: QuestionItemDescriptionProps) {
  return (
    <parts.ItemDescription {...omit(props, "children")}>{props.children ?? textLabel}</parts.ItemDescription>
  );
}

export type QuestionItemErrorProps = ComponentProps<typeof parts.ItemError>;

/** Why the answer doesn't fit, like "Enter an email address", unless you pass children. Rendered only then. */
export function QuestionItemError(props: QuestionItemErrorProps) {
  return <parts.ItemError {...omit(props, "children")}>{props.children ?? textLabel}</parts.ItemError>;
}

export type QuestionChoicesProps = ComponentProps<typeof parts.Choices>;

/** A radio group for a single choice or a checkbox group for a multiple one, unless you pass children. */
export function QuestionChoices(props: QuestionChoicesProps) {
  return (
    <parts.Choices {...omit(props, "children")}>
      {props.children ??
        ((state: Partial<QuestionChoicesState>) => {
          const options = () => (
            <For each={state.options} keyed={(option) => option.value}>
              {(option, index) => (
                // biome-ignore lint/a11y/noLabelWithoutControl: the label wraps UI SDK's radio or checkbox, which it names.
                <label data-question-option="">
                  <Show
                    when={state.kind === "single"}
                    fallback={
                      <KindCheckbox value={option().value} disabled={option().disabled}>
                        <KindCheckboxIndicator>
                          <Check />
                        </KindCheckboxIndicator>
                      </KindCheckbox>
                    }
                  >
                    <KindRadio value={option().value} disabled={option().disabled}>
                      <KindRadioIndicator />
                    </KindRadio>
                  </Show>
                  <span data-question-option-text="">
                    <span>{option().label}</span>
                    <Show when={option().description}>
                      <span data-question-option-description="">{option().description}</span>
                    </Show>
                    <Show when={option().disabledReason}>
                      <span data-question-option-description="">{option().disabledReason}</span>
                    </Show>
                  </span>
                  <Show when={index() < 9}>
                    <span aria-hidden="true" data-question-digit="">
                      {index() + 1}
                    </span>
                  </Show>
                </label>
              )}
            </For>
          );
          return (
            <Switch>
              <Match when={state.kind === "single"}>
                <KindRadioGroup
                  aria-labelledby={(state as Single).labelledBy}
                  data-agent-hidden={state.agentHidden}
                  controller={(state as Single).controller}
                  defaultValue={(state as Single).defaultValue}
                  readOnly={(state as Single).readOnly}
                >
                  {options()}
                </KindRadioGroup>
              </Match>
              <Match when={state.kind === "multiple"}>
                <KindCheckboxGroup
                  data-agent-hidden={state.agentHidden}
                  controller={(state as Multiple).controller}
                  defaultValue={(state as Multiple).defaultValue}
                  readOnly={(state as Multiple).readOnly}
                >
                  {options()}
                </KindCheckboxGroup>
              </Match>
            </Switch>
          );
        })}
    </parts.Choices>
  );
}

export type QuestionTextProps = ComponentProps<typeof parts.Text>;

/** A text box for a text question, unless you pass children. Enter adds a line; it never submits. */
export function QuestionText(props: QuestionTextProps) {
  return (
    <parts.Text {...omit(props, "children")}>
      {props.children ??
        ((state: Partial<QuestionTextState>) => (
          <Show when={state.controller}>
            <KindTextarea
              controller={state.controller}
              defaultValue={state.defaultValue}
              readonly={state.readOnly}
              placeholder={state.placeholder}
              aria-label={state.label}
              rows={3}
            />
          </Show>
        ))}
    </parts.Text>
  );
}

export type QuestionFieldProps = ComponentProps<typeof parts.Field>;

/**
 * A typed answer's control, unless you pass children: an Input for an email, URL, date and time or decimal number, a
 * Date Input, a Number Input for a whole number, a Switch for yes or no, and a Password Input with its reveal button
 * for a secret.
 */
export function QuestionField(props: QuestionFieldProps) {
  return <parts.Field {...omit(props, "children")}>{props.children ?? fieldControl}</parts.Field>;
}

const fieldControl = (state: Partial<QuestionFieldState>) => (
  <Switch>
    <Match when={state.kind === "input"}>
      <Input
        controller={(state as Field<"input">).controller}
        defaultValue={(state as Field<"input">).defaultValue}
        type={(state as Field<"input">).type}
        inputmode={(state as Field<"input">).inputMode}
        placeholder={(state as Field<"input">).placeholder}
        readonly={state.readOnly}
        aria-label={state.label}
      />
    </Match>
    <Match when={state.kind === "date"}>
      <DateInput
        controller={(state as Field<"date">).controller}
        defaultValue={(state as Field<"date">).defaultValue}
        readOnly={state.readOnly}
        aria-label={state.label}
      />
    </Match>
    <Match when={state.kind === "number"}>
      <NumberInput
        controller={(state as Field<"number">).controller}
        defaultValue={(state as Field<"number">).defaultValue}
        min={(state as Field<"number">).min}
        max={(state as Field<"number">).max}
        readOnly={state.readOnly}
      >
        <NumberInputGroup>
          <NumberInputControl placeholder={(state as Field<"number">).placeholder} aria-label={state.label} />
        </NumberInputGroup>
      </NumberInput>
    </Match>
    <Match when={state.kind === "boolean"}>
      <KindSwitch
        controller={(state as Field<"boolean">).controller}
        defaultChecked={(state as Field<"boolean">).defaultChecked}
        readOnly={state.readOnly}
        aria-label={state.label}
      >
        <KindSwitchThumb />
      </KindSwitch>
    </Match>
    <Match when={state.kind === "secret"}>
      <PasswordInput
        controller={(state as Field<"secret">).controller}
        readOnly={state.readOnly}
        autoComplete="off"
        data-agent-hidden=""
      >
        <PasswordInputControl placeholder={(state as Field<"secret">).placeholder} aria-label={state.label} />
        <PasswordInputToggle aria-label="Show secret" />
      </PasswordInput>
    </Match>
  </Switch>
);

export type QuestionSubmitProps = ComponentProps<typeof parts.Submit>;

/** Calls `onSubmit`. Reads the `submitLabel` unless you pass children. Rendered only while `onSubmit` is set. */
export function QuestionSubmit(props: QuestionSubmitProps) {
  return <parts.Submit {...omit(props, "children")}>{props.children ?? withPendingMark}</parts.Submit>;
}

export type QuestionSkipProps = ComponentProps<typeof parts.Skip>;

/** Calls `onSkip`. Reads the `skipLabel` unless you pass children. Rendered only while `onSkip` is set. */
export function QuestionSkip(props: QuestionSkipProps) {
  return <parts.Skip {...omit(props, "children")}>{props.children ?? withPendingMark}</parts.Skip>;
}

export type QuestionStatusProps = ComponentProps<typeof parts.Status>;

/**
 * "Sending answers" or "Skipping" while the host has them, unless you pass children. The pressed button holds the
 * running mark, so the words stand alone.
 */
export function QuestionStatus(props: QuestionStatusProps) {
  return (
    <parts.Status {...omit(props, "children")}>
      {props.children ?? ((state: { label: string }) => state.label)}
    </parts.Status>
  );
}

export type QuestionErrorProps = ComponentProps<typeof parts.Error>;

/** "Answers not sent. Try again." after a submission fails, unless you pass children. */
export function QuestionError(props: QuestionErrorProps) {
  return (
    <parts.Error {...omit(props, "children")}>{props.children ?? "Answers not sent. Try again."}</parts.Error>
  );
}

export type QuestionNoteProps = ComponentProps<typeof parts.Note>;

/** The `disabledReason`, unless you pass children. Rendered in the actions row while `disabled`. */
export function QuestionNote(props: QuestionNoteProps) {
  return (
    <parts.Note {...omit(props, "children")}>
      {props.children ?? ((state: { label: string }) => state.label)}
    </parts.Note>
  );
}

export type QuestionPreviewProps = ComponentProps<typeof parts.Preview>;

/** The chosen option's `preview` as written, unless you pass children. Rendered once a chosen option has one. */
export function QuestionPreview(props: QuestionPreviewProps) {
  return (
    <parts.Preview {...omit(props, "children")}>
      {props.children ?? ((state: { text: string }) => state.text)}
    </parts.Preview>
  );
}

export type QuestionBylineProps = ComponentProps<typeof parts.Byline>;

/** Who answered and when, from `answeredBy` and `answeredAt`, unless you pass children. */
export function QuestionByline(props: QuestionBylineProps) {
  return (
    <parts.Byline {...omit(props, "children")}>
      {props.children ??
        ((state: { text: string; at: string | undefined }) => (
          <Show when={state.at} fallback={state.text}>
            {(at) => <time datetime={at()}>{state.text}</time>}
          </Show>
        ))}
    </parts.Byline>
  );
}

export type QuestionSummaryProps = ComponentProps<typeof parts.Summary>;

/** "Answered" with each question and its answer, or "Skipped", then who answered and when, unless you pass children. */
export function QuestionSummary(props: QuestionSummaryProps) {
  return (
    <parts.Summary {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <span data-question-outcome="">
              <QuestionSummaryIcon />
              {state.outcome}
              <QuestionByline />
            </span>
            <Show when={state.items.length > 0}>
              <dl>
                <For each={state.items} keyed={(item) => item.id}>
                  {(item) => (
                    <div>
                      <dt>{item().prompt}</dt>
                      <Show when={item().answer !== undefined || !item().attachments?.length}>
                        <dd data-empty={item().answer === undefined ? "" : undefined}>
                          {item().answer ?? "No answer"}
                        </dd>
                      </Show>
                      <Show when={item().attachments?.length}>
                        <dd>
                          {item()
                            .attachments?.map(({ name }) => name)
                            .join("\n")}
                        </dd>
                      </Show>
                    </div>
                  )}
                </For>
              </dl>
            </Show>
          </>
        ))}
    </parts.Summary>
  );
}

const textLabel = (state: { label: string }) => state.label;

// The mark shows only while the button's call is pending (controls.css).
const withPendingMark = (state: { label: string }): JSX.Element => (
  <>
    <span data-kind-pending-mark="" data-status-mark="" data-status="running" aria-hidden="true" />
    {state.label}
  </>
);

// Lucide's check, as the status mark draws it.
function Check() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="3.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
