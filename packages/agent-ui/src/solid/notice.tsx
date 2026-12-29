import { noticePrimitive } from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { createMemo, omit } from "solid-js";
import { withMessages } from "./internal/messages.js";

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

export type NoticeProps = Omit<ComponentProps<typeof parts.Root>, "children" | "heading" | "icon"> & {
  /** A title of your own, like translated markup or a link, in place of `label`. Announcements read only `label`. */
  heading?: JSX.Element;
  /** A mark of your own in place of the variant's status mark. The variant still names it. */
  icon?: JSX.Element;
  /** The notice's text. */
  children?: JSX.Element;
  /** Buttons that act on the notice, like "Retry". */
  actions?: JSX.Element;
};

/**
 * A calm callout: its mark, its `label` as the title, the reset line with `resetsAt`, `children` as its text, then
 * `actions` and Dismiss while `onDismiss` is set and it's `dismissible`. To arrange the parts yourself, use
 * `NoticeRoot`.
 */
export function Notice(props: NoticeProps) {
  const rest = omit(props, "children", "actions", "heading", "icon");
  // Read once each: an element getter builds its nodes again on every read.
  const heading = createMemo(() => props.heading);
  const icon = createMemo(() => props.icon);
  return (
    <Root {...rest} heading={heading()} icon={icon()}>
      <NoticeIcon />
      <NoticeTitle />
      <NoticeReset />
      <NoticeDescription>{props.children}</NoticeDescription>
      <NoticeActions>{props.actions}</NoticeActions>
      <NoticeCopy>{(state: { label: string }) => state.label}</NoticeCopy>
      <NoticeDismiss />
    </Root>
  );
}

/** The bare root, for arranging the parts yourself. */
export const NoticeRoot = Root;

export type NoticeIconProps = ComponentProps<typeof parts.Icon>;

/** The variant's status mark, or the root's `icon`, unless you pass children. */
export function NoticeIcon(props: NoticeIconProps) {
  return <parts.Icon {...props}>{props.children ?? ((state) => state.icon as JSX.Element)}</parts.Icon>;
}
export const NoticeDescription = parts.Description;
export const NoticeActions = parts.Actions;
export const NoticeCopy = parts.Copy;
export const NoticeDismiss = parts.Dismiss;

export type NoticeTitleProps = ComponentProps<typeof parts.Title>;

/** The root's `heading`, else its `label`, unless you pass children. Rendered only with one of them. */
export function NoticeTitle(props: NoticeTitleProps) {
  return (
    <parts.Title {...props}>
      {props.children ?? ((state) => (state.heading as JSX.Element) ?? state.label)}
    </parts.Title>
  );
}

export type NoticeResetProps = ComponentProps<typeof parts.Reset>;

/** When the limit resets, like "Resets Tuesday at 9:00 AM.", unless you pass children. Rendered only with `resetsAt`. */
export function NoticeReset(props: NoticeResetProps) {
  return <parts.Reset {...props}>{props.children ?? ((state) => state.text)}</parts.Reset>;
}
