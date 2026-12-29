"use client";

import {
  type SubagentPanelItem,
  subagentPanelDetails,
  subagentPanelPrimitive,
  subagentPreviewPrimitive,
  subagentPrimitive,
} from "@kind-ui/agent-ui/core";
import { Avatar, AvatarImage } from "@ui-sdk/react/avatar";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps, ReactNode } from "react";
import { Markdown } from "./markdown.js";

const parts = createParts(subagentPrimitive, {
  root: "div",
  trigger: "button",
  avatar: "span",
  icon: "span",
  title: "span",
  meta: "span",
  link: "a",
  open: "button",
  progress: "p",
  content: "div",
  children: "div",
  cancel: "button",
  result: "div",
});

export type SubagentProps = Omit<ComponentProps<typeof parts.Root>, "children"> & {
  /** The subagent's own steps, like a `StepList` of `Tool`s. */
  children?: ReactNode;
};

/**
 * A subagent's run: its status, name and avatar, Open while it has an `href` or `onOpen`, its latest `progress`,
 * then its own steps, a Stop button while `onCancel` is set, and its `result` once complete. Its `children` are the
 * steps; to arrange the parts yourself, use `SubagentRoot`.
 */
export function Subagent({ children, ...props }: SubagentProps) {
  return (
    <parts.Root {...props}>
      {DEFAULT_HEADER}
      <SubagentContent>
        <SubagentChildren>{children}</SubagentChildren>
      </SubagentContent>
      {DEFAULT_END}
    </parts.Root>
  );
}

/** The bare root, for arranging the parts yourself. */
export const SubagentRoot = parts.Root;
export const SubagentTrigger = parts.Trigger;
export const SubagentIcon = parts.Icon;
export const SubagentContent = parts.Content;
export const SubagentChildren = parts.Children;

export type SubagentAvatarProps = ComponentProps<typeof parts.Avatar>;
const DEFAULT_SUBAGENT_AVATAR_CHILDREN: SubagentAvatarProps["children"] = ({ src, avatar }) =>
  avatar !== undefined ? (
    (avatar as ReactNode)
  ) : (
    <Avatar>
      <AvatarImage src={src} alt="" />
    </Avatar>
  );

/** Your `avatar`, else a UI SDK Avatar of `avatarSrc`, unless you pass children. Rendered only with one of them. */
export function SubagentAvatar({
  children = DEFAULT_SUBAGENT_AVATAR_CHILDREN,
  ...props
}: SubagentAvatarProps) {
  return <parts.Avatar {...props}>{children}</parts.Avatar>;
}

export type SubagentTitleProps = ComponentProps<typeof parts.Title>;
const DEFAULT_SUBAGENT_TITLE_CHILDREN: SubagentTitleProps["children"] = ({ title }) => title;

/** The `label`, else the `agentName`, unless you pass children. */
export function SubagentTitle({ children = DEFAULT_SUBAGENT_TITLE_CHILDREN, ...props }: SubagentTitleProps) {
  return <parts.Title {...props}>{children}</parts.Title>;
}

export type SubagentMetaProps = ComponentProps<typeof parts.Meta>;
const DEFAULT_SUBAGENT_META_CHILDREN: SubagentMetaProps["children"] = ({ label }) => label;

/**
 * The status in words, like "Working" or "Done in 12 s", or what needs attention, then the `model`, unless you
 * pass children.
 */
export function SubagentMeta({ children = DEFAULT_SUBAGENT_META_CHILDREN, ...props }: SubagentMetaProps) {
  return <parts.Meta {...props}>{children}</parts.Meta>;
}

export type SubagentLinkProps = ComponentProps<typeof parts.Link>;

/** A link to `href`, the subagent's own view. Reads "Open" unless you pass children. Rendered only with an `href`. */
export function SubagentLink({ children = "Open", ...props }: SubagentLinkProps) {
  return <parts.Link {...props}>{children}</parts.Link>;
}

export type SubagentOpenProps = ComponentProps<typeof parts.Open>;

/** Calls `onOpen`. Reads "Open" unless you pass children. Rendered only with `onOpen` and no `href`. */
export function SubagentOpen({ children = "Open", ...props }: SubagentOpenProps) {
  return <parts.Open {...props}>{children}</parts.Open>;
}

export type SubagentProgressProps = ComponentProps<typeof parts.Progress>;
const DEFAULT_SUBAGENT_PROGRESS_CHILDREN: SubagentProgressProps["children"] = ({ progress }) => progress;

/** The latest `progress`, unless you pass children. Rendered until the subagent completes. */
export function SubagentProgress({
  children = DEFAULT_SUBAGENT_PROGRESS_CHILDREN,
  ...props
}: SubagentProgressProps) {
  return <parts.Progress {...props}>{children}</parts.Progress>;
}

export type SubagentCancelProps = ComponentProps<typeof parts.Cancel>;

/** Calls `onCancel`. Reads "Stop" unless you pass children. Rendered only while the subagent can be stopped. */
export function SubagentCancel({ children = DEFAULT_CANCEL, ...props }: SubagentCancelProps) {
  return <parts.Cancel {...props}>{children}</parts.Cancel>;
}

export type SubagentResultProps = ComponentProps<typeof parts.Result>;
const DEFAULT_SUBAGENT_RESULT_CHILDREN: SubagentResultProps["children"] = ({ result }) =>
  result ? <Markdown source={result} /> : null;

/** The `result` as markdown, unless you pass children. Rendered only once the status is `complete`. */
export function SubagentResult({
  children = DEFAULT_SUBAGENT_RESULT_CHILDREN,
  ...props
}: SubagentResultProps) {
  return <parts.Result {...props}>{children}</parts.Result>;
}

// Shared, so an update doesn't render the default parts' wrappers again.
const DEFAULT_HEADER = (
  <>
    <SubagentTrigger>
      <SubagentIcon />
      <SubagentAvatar />
      <SubagentTitle />
      <SubagentMeta />
    </SubagentTrigger>
    <SubagentLink />
    <SubagentOpen />
    <SubagentProgress />
  </>
);

const DEFAULT_CANCEL = (
  <>
    <span data-kind-pending-mark="" data-status-mark="" data-status="running" aria-hidden="true" />
    Stop
  </>
);

const DEFAULT_END = (
  <>
    <SubagentCancel />
    <SubagentResult />
  </>
);

const panel = createParts(subagentPanelPrimitive, {
  root: "div",
  viewport: "div",
  list: "div",
  row: "div",
  empty: "p",
});
const preview = createParts(subagentPreviewPrimitive, {
  root: "div",
  trigger: "button",
  content: "div",
  mark: "span",
});

function PanelRow({ item }: { item: SubagentPanelItem }) {
  const { status, metadata, summary } = subagentPanelDetails(item);
  return (
    <panel.Row value={item.id}>
      <preview.Root item={item}>
        <preview.Trigger>
          <preview.Mark />
          <span data-subagent-title="">{item.title}</span>
          <span data-subagent-status="">{status}</span>
        </preview.Trigger>
        <preview.Content>
          <strong>{item.title}</strong>
          <p data-subagent-preview-meta="">{metadata}</p>
          {summary && <p data-subagent-preview="">{summary}</p>}
        </preview.Content>
      </preview.Root>
    </panel.Row>
  );
}

/** A scrollable history of subagents, with a detail card on each row. */
export function SubagentPanel(props: Omit<ComponentProps<typeof panel.Root>, "children">) {
  return (
    <panel.Root {...props}>
      <panel.Viewport>
        <panel.List>{({ items }) => items.map((item) => <PanelRow key={item.id} item={item} />)}</panel.List>
        <panel.Empty>No subagents yet</panel.Empty>
      </panel.Viewport>
    </panel.Root>
  );
}
