"use client";

import { guardrailNoticePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps, ReactNode } from "react";
import { useMessages, withMessages } from "./internal/messages.js";

const parts = createParts(guardrailNoticePrimitive, {
  root: "div",
  icon: "span",
  title: "p",
  reason: "p",
  "detail-trigger": "button",
  detail: "div",
  description: "div",
  actions: "div",
  dismiss: "button",
});
const Root = withMessages(parts.Root);

export type GuardrailNoticeProps = Omit<ComponentProps<typeof parts.Root>, "children"> & {
  /** More text under the reason. */
  children?: ReactNode;
  /** Buttons that act on the notice, like "Rephrase". */
  actions?: ReactNode;
};

/**
 * A notice that a guardrail blocked or filtered content: its mark and title, the `reason`, "Why?" with the
 * `detail` while there is one, any `children`, then `actions` and Dismiss while `onDismiss` is set. To arrange the parts yourself,
 * use `GuardrailNoticeRoot`.
 */
export function GuardrailNotice({ children, actions, ...props }: GuardrailNoticeProps) {
  const messages = useMessages();
  return (
    <parts.Root {...props} messages={props.messages ?? messages}>
      <GuardrailNoticeIcon />
      <GuardrailNoticeTitle />
      <GuardrailNoticeReason />
      <GuardrailNoticeDetailTrigger />
      <GuardrailNoticeDetail />
      {children === undefined ? null : <GuardrailNoticeDescription>{children}</GuardrailNoticeDescription>}
      <GuardrailNoticeActions>{actions}</GuardrailNoticeActions>
      <GuardrailNoticeDismiss />
    </parts.Root>
  );
}

/** The bare root, for arranging the parts yourself. */
export const GuardrailNoticeRoot = Root;
export const GuardrailNoticeIcon = parts.Icon;
export const GuardrailNoticeDescription = parts.Description;
export const GuardrailNoticeActions = parts.Actions;
export const GuardrailNoticeDismiss = parts.Dismiss;

export type GuardrailNoticeTitleProps = ComponentProps<typeof parts.Title>;
const DEFAULT_GUARDRAIL_NOTICE_TITLE_CHILDREN: GuardrailNoticeTitleProps["children"] = ({ label }) => label;

/** The `label`, else "Response blocked" or "Response filtered", unless you pass children. */
export function GuardrailNoticeTitle({
  children = DEFAULT_GUARDRAIL_NOTICE_TITLE_CHILDREN,
  ...props
}: GuardrailNoticeTitleProps) {
  return <parts.Title {...props}>{children}</parts.Title>;
}

export type GuardrailNoticeReasonProps = ComponentProps<typeof parts.Reason>;
const DEFAULT_GUARDRAIL_NOTICE_REASON_CHILDREN: GuardrailNoticeReasonProps["children"] = ({ reason }) =>
  reason;

/** The `reason`, unless you pass children. Rendered only with a `reason`. */
export function GuardrailNoticeReason({
  children = DEFAULT_GUARDRAIL_NOTICE_REASON_CHILDREN,
  ...props
}: GuardrailNoticeReasonProps) {
  return <parts.Reason {...props}>{children}</parts.Reason>;
}

export type GuardrailNoticeDetailTriggerProps = ComponentProps<typeof parts.DetailTrigger>;
const DEFAULT_GUARDRAIL_NOTICE_DETAIL_TRIGGER_CHILDREN: GuardrailNoticeDetailTriggerProps["children"] = ({
  label,
}) => label;

/** Shows and hides the detail. Reads "Why?" unless you pass children. Rendered only with a `detail`. */
export function GuardrailNoticeDetailTrigger({
  children = DEFAULT_GUARDRAIL_NOTICE_DETAIL_TRIGGER_CHILDREN,
  ...props
}: GuardrailNoticeDetailTriggerProps) {
  return <parts.DetailTrigger {...props}>{children}</parts.DetailTrigger>;
}

export type GuardrailNoticeDetailProps = ComponentProps<typeof parts.Detail>;
const DEFAULT_GUARDRAIL_NOTICE_DETAIL_CHILDREN: GuardrailNoticeDetailProps["children"] = ({ detail }) => (
  <p>{detail}</p>
);

/** The `detail`, unless you pass children. Rendered only with a `detail`; find in page reaches it while hidden. */
export function GuardrailNoticeDetail({
  children = DEFAULT_GUARDRAIL_NOTICE_DETAIL_CHILDREN,
  ...props
}: GuardrailNoticeDetailProps) {
  return <parts.Detail {...props}>{children}</parts.Detail>;
}
