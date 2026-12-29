"use client";

import {
  type CheckpointChoiceOptions,
  type CheckpointDialogState,
  type CheckpointOptions,
  checkpointPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps, ReactNode } from "react";
import {
  KindAlertDialog,
  KindAlertDialogBackdrop,
  KindAlertDialogContent,
  KindAlertDialogDescription,
  KindAlertDialogTitle,
  KindAlertDialogTrigger,
} from "./internal/alert-dialog.js";
import { withMessages } from "./internal/messages.js";
import { KindRadio, KindRadioGroup, KindRadioIndicator } from "./internal/radio.js";
import { KindTooltip, KindTooltipContent, KindTooltipTrigger } from "./internal/tooltip.js";

const parts = createParts(checkpointPrimitive, {
  root: "div",
  label: "span",
  description: "span",
  line: "span",
  "disabled-reason": "span",
  restore: "div",
  restored: "span",
  scope: "div",
  compare: "button",
  error: "span",
  cancel: "button",
  confirm: "button",
});
const Root = withMessages(parts.Root);

type CheckpointPartProps = Omit<ComponentProps<typeof parts.Root>, "restoreChoices" | "onRestore">;
export type CheckpointProps = CheckpointPartProps & CheckpointOptions;
export type CheckpointChoiceProps = CheckpointPartProps & CheckpointChoiceOptions;

/**
 * A marker in the conversation that a person can restore. Restore opens a dialog that asks before calling
 * `onRestore`. Any `children` replace the default parts.
 */
export function Checkpoint(props: CheckpointChoiceProps): ReactNode;
export function Checkpoint(props: CheckpointProps): ReactNode;
export function Checkpoint({ children = DEFAULT_PARTS, ...props }: CheckpointProps | CheckpointChoiceProps) {
  return <Root {...props}>{children}</Root>;
}

export const CheckpointLine = parts.Line;

export type CheckpointLabelProps = ComponentProps<typeof parts.Label>;
const DEFAULT_CHECKPOINT_LABEL_CHILDREN: CheckpointLabelProps["children"] = ({ label }) => label;

/** The `label`, unless you pass children. */
export function CheckpointLabel({
  children = DEFAULT_CHECKPOINT_LABEL_CHILDREN,
  ...props
}: CheckpointLabelProps) {
  return <parts.Label {...props}>{children}</parts.Label>;
}

export type CheckpointDescriptionProps = ComponentProps<typeof parts.Description>;
const DEFAULT_CHECKPOINT_DESCRIPTION_CHILDREN: CheckpointDescriptionProps["children"] = ({ description }) =>
  description;

/** The `description`, unless you pass children. Rendered only with one. */
export function CheckpointDescription({
  children = DEFAULT_CHECKPOINT_DESCRIPTION_CHILDREN,
  ...props
}: CheckpointDescriptionProps) {
  return <parts.Description {...props}>{children}</parts.Description>;
}

export type CheckpointDisabledReasonProps = ComponentProps<typeof parts.DisabledReason>;
const DEFAULT_CHECKPOINT_DISABLED_REASON_CHILDREN: CheckpointDisabledReasonProps["children"] = ({ text }) =>
  text;

export function CheckpointDisabledReason({
  children = DEFAULT_CHECKPOINT_DISABLED_REASON_CHILDREN,
  ...props
}: CheckpointDisabledReasonProps) {
  return <parts.DisabledReason {...props}>{children}</parts.DisabledReason>;
}

export type CheckpointRestoreProps = ComponentProps<typeof parts.Restore>;
const DEFAULT_CHECKPOINT_RESTORE_CHILDREN: CheckpointRestoreProps["children"] = ({
  controller,
  dismissible,
  disabled,
  disabledReason,
  ...dialog
}) => (
  <KindAlertDialog controller={controller} dismissible={dismissible}>
    <KindTooltip type="label">
      <KindTooltipTrigger
        render={<KindAlertDialogTrigger disabled={disabled} focusableWhenDisabled />}
        aria-description={disabledReason || undefined}
        data-checkpoint-trigger=""
        data-kind-icon-button=""
      />
      <KindTooltipContent>Restore checkpoint</KindTooltipContent>
    </KindTooltip>
    <CheckpointDialog {...dialog} />
  </KindAlertDialog>
);

/**
 * Restore and its dialog, unless you pass children: a function that gets the Alert Dialog's props. Rendered only
 * while `onRestore` or `disabledReason` is set and the checkpoint isn't `restored`.
 */
export function CheckpointRestore({
  children = DEFAULT_CHECKPOINT_RESTORE_CHILDREN,
  ...props
}: CheckpointRestoreProps) {
  return <parts.Restore {...props}>{children}</parts.Restore>;
}

export type CheckpointDialogProps = Omit<
  CheckpointDialogState,
  "controller" | "dismissible" | "busy" | "disabled" | "disabledReason"
> & {
  busy?: boolean;
  children?: ReactNode;
};

/**
 * The dialog's backdrop and content: its title, the checkpoint's description, the scope, the loss sentence as its
 * description, and the answers, unless you pass children, which replace the scope and the answers.
 */
export function CheckpointDialog({
  title,
  point,
  description,
  note,
  initialFocus,
  busy,
  children,
}: CheckpointDialogProps) {
  return (
    <>
      <KindAlertDialogBackdrop />
      <KindAlertDialogContent initialFocus={initialFocus} aria-busy={busy || undefined}>
        <KindAlertDialogTitle>{title}</KindAlertDialogTitle>
        {point ? <p data-checkpoint-point="">{point}</p> : null}
        {children ?? (
          <>
            <CheckpointScope />
            <CheckpointLoss description={description} note={note} />
            {DEFAULT_ANSWERS}
          </>
        )}
      </KindAlertDialogContent>
    </>
  );
}

export type CheckpointLossProps = Pick<CheckpointDialogState, "description" | "note">;

/** The loss sentence, then the note, as the dialog's description, so both are read as it opens. */
export function CheckpointLoss({ description, note }: CheckpointLossProps) {
  return (
    <KindAlertDialogDescription data-checkpoint-loss="">
      <span data-checkpoint-loss-text="">{description}</span>
      <span data-checkpoint-note="">{note}</span>
    </KindAlertDialogDescription>
  );
}

export type CheckpointScopeProps = ComponentProps<typeof parts.Scope>;
const DEFAULT_CHECKPOINT_SCOPE_CHILDREN: CheckpointScopeProps["children"] = ({
  controller,
  defaultValue,
  options,
  label,
  readOnly,
}) => (
  <>
    <span aria-hidden="true" data-checkpoint-scope-label="">
      {label}
    </span>
    <KindRadioGroup
      controller={controller}
      defaultValue={defaultValue}
      readOnly={readOnly}
      aria-label={label}
      data-agent-hidden=""
    >
      {options.map((option) => (
        // biome-ignore lint/a11y/noLabelWithoutControl: the label wraps UI SDK's radio, which it names.
        <label key={option.value} data-checkpoint-option="">
          <KindRadio value={option.value} disabled={option.disabled}>
            <KindRadioIndicator />
          </KindRadio>
          {option.label}
          {option.description ? (
            <span data-checkpoint-option-description="">{option.description}</span>
          ) : null}
          {option.reason ? <span data-checkpoint-option-reason="">{option.reason}</span> : null}
        </label>
      ))}
    </KindRadioGroup>
  </>
);

/**
 * "Restore" and its choices, unless you pass children: a function that gets the Radio group's props.
 */
export function CheckpointScope({
  children = DEFAULT_CHECKPOINT_SCOPE_CHILDREN,
  ...props
}: CheckpointScopeProps) {
  return <parts.Scope {...props}>{children}</parts.Scope>;
}

export type CheckpointCompareProps = ComponentProps<typeof parts.Compare>;

/** Calls `onCompare`. Reads "Compare" with its icon unless you pass children. Rendered only with `onCompare`. */
export function CheckpointCompare({ children = COMPARE_LABEL, ...props }: CheckpointCompareProps) {
  return <parts.Compare {...props}>{children}</parts.Compare>;
}

export type CheckpointRestoredProps = ComponentProps<typeof parts.Restored>;
const DEFAULT_CHECKPOINT_RESTORED_CHILDREN: CheckpointRestoredProps["children"] = ({ outcome, meta }) => (
  <>
    <span aria-hidden="true" data-status-mark="" data-status="complete" />
    {outcome}
    {meta ? <span data-checkpoint-outcome-meta="">{meta}</span> : null}
  </>
);

/**
 * "Restored code and conversation" with a check and what it brought back, in Restore's place once the host restores
 * the checkpoint, unless you pass children.
 */
export function CheckpointRestored({
  children = DEFAULT_CHECKPOINT_RESTORED_CHILDREN,
  ...props
}: CheckpointRestoredProps) {
  return <parts.Restored {...props}>{children}</parts.Restored>;
}

export type CheckpointErrorProps = ComponentProps<typeof parts.Error>;

/** "Couldn't restore. Try again." after a restore fails, unless you pass children. */
export function CheckpointError({
  children = "Couldn't restore. Try again.",
  ...props
}: CheckpointErrorProps) {
  return <parts.Error {...props}>{children}</parts.Error>;
}

export type CheckpointCancelProps = ComponentProps<typeof parts.Cancel>;

/** Closes the dialog. Reads "Cancel" unless you pass children. */
export function CheckpointCancel({ children = "Cancel", ...props }: CheckpointCancelProps) {
  return <parts.Cancel {...props}>{children}</parts.Cancel>;
}

export type CheckpointConfirmProps = ComponentProps<typeof parts.Confirm>;

/** Calls `onRestore`. Reads "Restore", with a running mark while the restore is pending, unless you pass children. */
export function CheckpointConfirm({ children = CONFIRM_LABEL, ...props }: CheckpointConfirmProps) {
  return <parts.Confirm {...props}>{children}</parts.Confirm>;
}

// The mark shows only while the restore is pending (controls.css).
const CONFIRM_LABEL = (
  <>
    <span data-kind-pending-mark="" data-status-mark="" data-status="running" aria-hidden="true" />
    Restore
  </>
);

const COMPARE_LABEL = (
  <>
    <span data-checkpoint-compare-icon="" aria-hidden="true" />
    Compare
  </>
);

// Shared, so an update doesn't render the default parts' wrappers again.
const DEFAULT_ANSWERS = (
  <div data-checkpoint-answers="">
    <CheckpointCompare />
    <CheckpointError />
    <CheckpointCancel />
    <CheckpointConfirm />
  </div>
);

const DEFAULT_PARTS = (
  <>
    <CheckpointLabel />
    <CheckpointDescription />
    <CheckpointLine />
    <CheckpointDisabledReason />
    <CheckpointRestore />
    <CheckpointRestored />
  </>
);
