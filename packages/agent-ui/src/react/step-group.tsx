"use client";

import { codeSpans, stepGroupHeaderPrimitive, stepGroupPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import { type ComponentProps, Fragment, type ReactNode } from "react";

const parts = createParts(stepGroupPrimitive, {
  root: "div",
  trigger: "button",
  icon: "span",
  title: "span",
  meta: "span",
  content: "div",
  children: "div",
  viewport: "div",
  rows: "div",
  row: "div",
});

const header = createParts(stepGroupHeaderPrimitive, {
  root: "div",
  trigger: "button",
  icon: "span",
  title: "span",
  meta: "span",
});

export type StepGroupHeaderProps = ComponentProps<typeof header.Root>;

/**
 * A disclosure for work rows rendered elsewhere by the host. Pass `children`, a `StepGroupHeaderTrigger` holding the
 * parts, your own icon or a trailing time among them, to arrange it yourself.
 */
export function StepGroupHeader({ children, ...props }: StepGroupHeaderProps) {
  return <header.Root {...props}>{children !== undefined ? children : HEADER_TRIGGER}</header.Root>;
}

export const StepGroupHeaderTrigger = header.Trigger;
/** The header's status mark. Leave it out for an icon of your own. */
export const StepGroupHeaderIcon = header.Icon;

export type StepGroupHeaderTitleProps = ComponentProps<typeof header.Title>;
const DEFAULT_HEADER_TITLE_CHILDREN: StepGroupHeaderTitleProps["children"] = ({ title }) => withCode(title);

/** The work in words, with code as `code`, unless you pass children. */
export function StepGroupHeaderTitle({
  children = DEFAULT_HEADER_TITLE_CHILDREN,
  ...props
}: StepGroupHeaderTitleProps) {
  return <header.Title {...props}>{children}</header.Title>;
}

export type StepGroupHeaderMetaProps = ComponentProps<typeof header.Meta>;
const DEFAULT_HEADER_META_CHILDREN: StepGroupHeaderMetaProps["children"] = ({ meta }) => meta;

/** "3 of 5", "1 waiting" or the duration, unless you pass children. */
export function StepGroupHeaderMeta({
  children = DEFAULT_HEADER_META_CHILDREN,
  ...props
}: StepGroupHeaderMetaProps) {
  return <header.Meta {...props}>{children}</header.Meta>;
}

export type StepGroupProps = Omit<ComponentProps<typeof parts.Root>, "children"> & {
  /** The group's content: the steps, like a `StepList` of `Tool`s, `Terminal`s or `Subagent`s, or anything else. */
  children?: ReactNode;
};

/**
 * One line that names a turn's work and opens to its content. Its `children` are that content, the host's own steps
 * or anything else; to arrange the parts yourself, use `StepGroupRoot`.
 */
export function StepGroup({ children, ...props }: StepGroupProps) {
  return (
    <parts.Root {...props}>
      {DEFAULT_TRIGGER}
      <StepGroupContent>
        <StepGroupChildren>{children}</StepGroupChildren>
      </StepGroupContent>
    </parts.Root>
  );
}

/** The bare root, for arranging the parts yourself. */
export const StepGroupRoot = parts.Root;
export const StepGroupTrigger = parts.Trigger;
export const StepGroupIcon = parts.Icon;
export const StepGroupContent = parts.Content;
export const StepGroupChildren = parts.Children;
export const StepGroupViewport = parts.Viewport;
export const StepGroupRows = parts.Rows;
export const StepGroupRow = parts.Row;

// Text with its backticks as `code`.
const withCode = (text: string) =>
  codeSpans(text).map((piece, index) =>
    // biome-ignore lint/suspicious/noArrayIndexKey: the pieces never move.
    index % 2 ? <code key={index}>{piece}</code> : <Fragment key={index}>{piece}</Fragment>,
  );

export type StepGroupTitleProps = ComponentProps<typeof parts.Title>;
const DEFAULT_STEP_GROUP_TITLE_CHILDREN: StepGroupTitleProps["children"] = ({ title }) => withCode(title);

/** The work in words, with code as `code`, unless you pass children. */
export function StepGroupTitle({
  children = DEFAULT_STEP_GROUP_TITLE_CHILDREN,
  ...props
}: StepGroupTitleProps) {
  return <parts.Title {...props}>{children}</parts.Title>;
}

export type StepGroupMetaProps = ComponentProps<typeof parts.Meta>;
const DEFAULT_STEP_GROUP_META_CHILDREN: StepGroupMetaProps["children"] = ({ meta }) => meta;

/** "3 of 5", "1 waiting", "1 failed · 41 sec" or the duration, unless you pass children. */
export function StepGroupMeta({ children = DEFAULT_STEP_GROUP_META_CHILDREN, ...props }: StepGroupMetaProps) {
  return <parts.Meta {...props}>{children}</parts.Meta>;
}

// Shared, so an update doesn't render the default parts' wrappers again.
const DEFAULT_TRIGGER = (
  <StepGroupTrigger>
    <StepGroupIcon />
    <StepGroupTitle />
    <StepGroupMeta />
  </StepGroupTrigger>
);

const HEADER_TRIGGER = (
  <StepGroupHeaderTrigger>
    <StepGroupHeaderIcon />
    <StepGroupHeaderTitle />
    <StepGroupHeaderMeta />
  </StepGroupHeaderTrigger>
);
