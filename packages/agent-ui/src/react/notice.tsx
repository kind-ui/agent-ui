"use client";

import { noticePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps, ReactNode } from "react";
import { useMessages, withMessages } from "./internal/messages.js";

const parts = createParts(noticePrimitive, {
  root: "div",
  icon: "span",
  title: "p",
  description: "div",
  reset: "p",
  actions: "div",
  copy: "button",
  dismiss: "button",
});
const Root = withMessages(parts.Root);

export type NoticeProps = Omit<ComponentProps<typeof parts.Root>, "children"> & {
  /** The notice's text. */
  children?: ReactNode;
  /** Buttons that act on the notice, like "Retry". */
  actions?: ReactNode;
};

/**
 * A calm callout: its mark, its `label` as the title, the reset line with `resetsAt`, `children` as its text, then
 * `actions` and Dismiss while `onDismiss` is set and it's `dismissible`. To arrange the parts yourself, use
 * `NoticeRoot`.
 */
export function Notice({ children, actions, ...props }: NoticeProps) {
  const messages = useMessages();
  return (
    <parts.Root {...props} messages={props.messages ?? messages}>
      <NoticeIcon />
      <NoticeTitle />
      <NoticeReset />
      <NoticeDescription>{children}</NoticeDescription>
      <NoticeActions>{actions}</NoticeActions>
      <NoticeCopy>{({ label }) => label}</NoticeCopy>
      <NoticeDismiss />
    </parts.Root>
  );
}

/** The bare root, for arranging the parts yourself. */
export const NoticeRoot = Root;
export const NoticeIcon = parts.Icon;
export const NoticeDescription = parts.Description;
export const NoticeActions = parts.Actions;
export const NoticeCopy = parts.Copy;
export const NoticeDismiss = parts.Dismiss;

export type NoticeTitleProps = ComponentProps<typeof parts.Title>;
const DEFAULT_NOTICE_TITLE_CHILDREN: NoticeTitleProps["children"] = ({ label }) => label;

/** The `label`, unless you pass children. Rendered only with a `label`. */
export function NoticeTitle({ children = DEFAULT_NOTICE_TITLE_CHILDREN, ...props }: NoticeTitleProps) {
  return <parts.Title {...props}>{children}</parts.Title>;
}

export type NoticeResetProps = ComponentProps<typeof parts.Reset>;
const DEFAULT_NOTICE_RESET_CHILDREN: NoticeResetProps["children"] = ({ text }) => text;

/** When the limit resets, like "Resets Tuesday at 9:00 AM.", unless you pass children. Rendered only with `resetsAt`. */
export function NoticeReset({ children = DEFAULT_NOTICE_RESET_CHILDREN, ...props }: NoticeResetProps) {
  return <parts.Reset {...props}>{children}</parts.Reset>;
}
