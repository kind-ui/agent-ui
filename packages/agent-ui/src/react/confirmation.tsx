"use client";

import {
  type ConfirmationOverflowState,
  codeSpans,
  confirmationMorePrimitive,
  confirmationPrimitive,
  WORDS,
} from "@kind-ui/agent-ui/core";
import { MenuTrigger } from "@ui-sdk/react/menu";
import { createParts } from "@ui-sdk/react/primitive";
import { type ComponentProps, Fragment } from "react";
import { KindMenu, KindMenuContent, KindMenuItem } from "./internal/menu.js";
import { KindTextarea } from "./internal/textarea.js";

const parts = createParts(confirmationPrimitive, {
  root: "div",
  title: "div",
  meta: "span",
  risk: "div",
  "risk-icon": "span",
  reason: "div",
  choices: "div",
  body: "div",
  more: "div",
  option: "button",
  approve: "button",
  always: "button",
  deny: "button",
  cancel: "button",
  error: "span",
  detail: "div",
  outcome: "div",
  "outcome-icon": "span",
  byline: "span",
  note: "div",
});

const moreParts = createParts(confirmationMorePrimitive, {
  root: "div",
  trigger: "span",
  content: "div",
});

export type ConfirmationProps = ComponentProps<typeof parts.Root>;

/**
 * Asks a person to approve or deny a request, then shows what was decided. Only the choices the host supplies
 * (`onDeny`, `onAlwaysAllow`, `onApprove`) render, in that order. Any `children` replace the default parts.
 */
export function Confirmation({ children, ...props }: ConfirmationProps) {
  return <parts.Root {...props}>{children !== undefined ? children : DEFAULT_PARTS}</parts.Root>;
}

export const ConfirmationChoices = parts.Choices;
export const ConfirmationBody = parts.Body;
export const ConfirmationOutcomeIcon = parts.OutcomeIcon;
export const ConfirmationRiskIcon = parts.RiskIcon;

/** Text with its backticks as `code`. */
export const withCode = (text: string) =>
  codeSpans(text).map((piece, index) =>
    index % 2 ? <code key={index}>{piece}</code> : <Fragment key={index}>{piece}</Fragment>,
  );

export type ConfirmationTitleProps = ComponentProps<typeof parts.Title>;
const DEFAULT_CONFIRMATION_TITLE_CHILDREN: ConfirmationTitleProps["children"] = ({ label }) =>
  withCode(label);

/** The `label`, unless you pass children. Rendered only while `label` is set, and hidden inside a Tool. */
export function ConfirmationTitle({
  children = DEFAULT_CONFIRMATION_TITLE_CHILDREN,
  ...props
}: ConfirmationTitleProps) {
  return <parts.Title {...props}>{children}</parts.Title>;
}

export type ConfirmationMetaProps = ComponentProps<typeof parts.Meta>;
const DEFAULT_CONFIRMATION_META_CHILDREN: ConfirmationMetaProps["children"] = ({ text }) => text;

/** "Sending decision", else the deadline ("Decide in 4 min", then "Expired"), unless you pass children. */
export function ConfirmationMeta({
  children = DEFAULT_CONFIRMATION_META_CHILDREN,
  ...props
}: ConfirmationMetaProps) {
  return <parts.Meta {...props}>{children}</parts.Meta>;
}

export type ConfirmationRiskProps = ComponentProps<typeof parts.Risk>;
const DEFAULT_CONFIRMATION_RISK_CHILDREN: ConfirmationRiskProps["children"] = ({ text }) => (
  <>
    <ConfirmationRiskIcon />
    <span>{withCode(text)}</span>
  </>
);

/** The `riskText` after a warning mark, unless you pass children. Rendered only while `riskText` is set. */
export function ConfirmationRisk({
  children = DEFAULT_CONFIRMATION_RISK_CHILDREN,
  ...props
}: ConfirmationRiskProps) {
  return <parts.Risk {...props}>{children}</parts.Risk>;
}

export type ConfirmationReasonProps = ComponentProps<typeof parts.Reason>;
const DEFAULT_CONFIRMATION_REASON_CHILDREN: ConfirmationReasonProps["children"] = ({
  controller,
  readOnly,
  label,
}) => (
  <KindTextarea
    controller={controller}
    readOnly={readOnly}
    aria-label={label}
    placeholder="Add a reason (optional)"
    rows={2}
  />
);

/**
 * A box for the reason Deny sends, unless you pass children. Rendered with the `reason` option once a person's Deny
 * opens it, or once a person presses a decision option that asks for feedback.
 */
export function ConfirmationReason({
  children = DEFAULT_CONFIRMATION_REASON_CHILDREN,
  ...props
}: ConfirmationReasonProps) {
  return <parts.Reason {...props}>{children}</parts.Reason>;
}

export type ConfirmationApproveProps = ComponentProps<typeof parts.Approve>;

export type ConfirmationOptionProps = ComponentProps<typeof parts.Option>;

export function ConfirmationOption({ children = withPendingMark, ...props }: ConfirmationOptionProps) {
  return <parts.Option {...props}>{children}</parts.Option>;
}

function ConfirmationMoreMenu(props: ComponentProps<typeof moreParts.Root>) {
  return (
    <moreParts.Root {...props}>
      {(menu) => (
        <KindMenu {...menu}>
          <moreParts.Trigger>
            {(trigger) => <MenuTrigger {...trigger}>{WORDS.moreOptions}</MenuTrigger>}
          </moreParts.Trigger>
          <moreParts.Content>
            <KindMenuContent align="start" sideOffset={6}>
              {props.options?.map((option) => (
                <KindMenuItem
                  key={option.id}
                  value={option.id}
                  label={option.label}
                  {...(option.disabled !== undefined && { disabled: option.disabled })}
                >
                  {option.label}
                </KindMenuItem>
              ))}
            </KindMenuContent>
          </moreParts.Content>
        </KindMenu>
      )}
    </moreParts.Root>
  );
}

export function ConfirmationMore() {
  return <parts.More>{(state: ConfirmationOverflowState) => <ConfirmationMoreMenu {...state} />}</parts.More>;
}

/** Calls `onApprove`. Reads the `approveLabel` unless you pass children. Rendered only while `onApprove` is set. */
export function ConfirmationApprove({ children = withPendingMark, ...props }: ConfirmationApproveProps) {
  return <parts.Approve {...props}>{children}</parts.Approve>;
}

export type ConfirmationAlwaysProps = ComponentProps<typeof parts.Always>;

/**
 * Calls `onAlwaysAllow`, which approves and asks the host to remember. Reads the `alwaysLabel` and `alwaysTarget`
 * unless you pass children. Rendered only while `onAlwaysAllow` is set and `risk` isn't `"danger"`.
 */
export function ConfirmationAlways({ children = withPendingMark, ...props }: ConfirmationAlwaysProps) {
  return <parts.Always {...props}>{children}</parts.Always>;
}

export type ConfirmationDenyProps = ComponentProps<typeof parts.Deny>;

/**
 * Calls `onDeny`. With `reason`, a person's first press opens the reason box instead. Reads the `denyLabel` unless
 * you pass children. Rendered only while `onDeny` is set.
 */
export function ConfirmationDeny({ children = withPendingMark, ...props }: ConfirmationDenyProps) {
  return <parts.Deny {...props}>{children}</parts.Deny>;
}

export type ConfirmationCancelProps = ComponentProps<typeof parts.Cancel>;

/** Closes the reason box without deciding. Reads "Cancel" unless you pass children. Rendered while the box is open. */
export function ConfirmationCancel({ children = "Cancel", ...props }: ConfirmationCancelProps) {
  return <parts.Cancel {...props}>{children}</parts.Cancel>;
}

export type ConfirmationErrorProps = ComponentProps<typeof parts.Error>;

/** "Decision not sent. Try again." while the host reports `submit-failed`, unless you pass children. */
export function ConfirmationError({ children = WORDS.notSentRetry, ...props }: ConfirmationErrorProps) {
  return <parts.Error {...props}>{children}</parts.Error>;
}

export type ConfirmationDetailProps = ComponentProps<typeof parts.Detail>;
const DEFAULT_CONFIRMATION_DETAIL_CHILDREN: ConfirmationDetailProps["children"] = ({ text }) =>
  withCode(text);

/** The `alwaysDetail`, unless you pass children. Rendered under the choices while Always allow shows. */
export function ConfirmationDetail({
  children = DEFAULT_CONFIRMATION_DETAIL_CHILDREN,
  ...props
}: ConfirmationDetailProps) {
  return <parts.Detail {...props}>{children}</parts.Detail>;
}

export type ConfirmationNoteProps = ComponentProps<typeof parts.Note>;
const DEFAULT_CONFIRMATION_NOTE_CHILDREN: ConfirmationNoteProps["children"] = ({ text }) => text;

/** The `disabledReason`, unless you pass children. Rendered under the choices while `disabled`. */
export function ConfirmationNote({
  children = DEFAULT_CONFIRMATION_NOTE_CHILDREN,
  ...props
}: ConfirmationNoteProps) {
  return <parts.Note {...props}>{children}</parts.Note>;
}

export type ConfirmationBylineProps = ComponentProps<typeof parts.Byline>;
const DEFAULT_CONFIRMATION_BYLINE_CHILDREN: ConfirmationBylineProps["children"] = ({ text, at }) =>
  at ? <time dateTime={at}>{text}</time> : text;

/** Who decided and when, from the decision's `by` and `at`, unless you pass children. */
export function ConfirmationByline({
  children = DEFAULT_CONFIRMATION_BYLINE_CHILDREN,
  ...props
}: ConfirmationBylineProps) {
  return <parts.Byline {...props}>{children}</parts.Byline>;
}

export type ConfirmationOutcomeProps = ComponentProps<typeof parts.Outcome>;
const DEFAULT_CONFIRMATION_OUTCOME_CHILDREN: ConfirmationOutcomeProps["children"] = ({ label, reason }) => (
  <>
    <ConfirmationOutcomeIcon />
    <span data-confirmation-label="">{withCode(label)}</span>{" "}
    {reason ? <span data-confirmation-reason="">{reason}</span> : null}
    <ConfirmationByline />
  </>
);

/**
 * Where the request stands, like "Approved", with the denial's reason and who decided and when, unless you pass
 * children.
 */
export function ConfirmationOutcome({
  children = DEFAULT_CONFIRMATION_OUTCOME_CHILDREN,
  ...props
}: ConfirmationOutcomeProps) {
  return <parts.Outcome {...props}>{children}</parts.Outcome>;
}

// The mark shows only while the button's call is pending (controls.css).
const withPendingMark = ({ label }: { label: string }) => (
  <>
    <span data-kind-pending-mark="" data-status-mark="" data-status="running" aria-hidden="true" />
    {withCode(label)}
  </>
);

// Shared, so an update to the request doesn't render the default parts' wrappers again.
const DEFAULT_PARTS = (
  <>
    <ConfirmationTitle />
    <ConfirmationMeta />
    <ConfirmationRisk />
    <ConfirmationReason />
    <ConfirmationBody />
    <ConfirmationChoices>
      {({ decisionOptions }) => (
        <>
          <ConfirmationCancel />
          <ConfirmationDeny />
          <ConfirmationAlways />
          <ConfirmationApprove />
          {decisionOptions.map(({ id }) => (
            <ConfirmationOption key={id} value={id} />
          ))}
          <ConfirmationMore />
          <ConfirmationError />
        </>
      )}
    </ConfirmationChoices>
    <ConfirmationDetail />
    <ConfirmationNote />
    <ConfirmationOutcome />
  </>
);
