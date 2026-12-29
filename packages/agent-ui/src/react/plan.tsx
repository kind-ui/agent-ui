"use client";

import { planPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack } from "@ui-sdk/react/progress";
import type { ComponentProps } from "react";
import { Markdown } from "./markdown.js";

const parts = createParts(planPrimitive, {
  root: "div",
  trigger: "button",
  header: "div",
  icon: "span",
  title: "span",
  meta: "span",
  content: "div",
  body: "div",
  progress: "div",
  list: "ol",
  item: "li",
  "item-icon": "span",
  "item-title": "span",
  "item-description": "span",
  accept: "button",
  outcome: "div",
  "outcome-icon": "span",
});

export type PlanProps = ComponentProps<typeof parts.Root>;

/**
 * The steps an agent plans to take, with how many are done and, while `onAccept` is set, an Accept button that
 * "Accepted" replaces. Any `children` replace the default parts.
 */
export function Plan({ children, ...props }: PlanProps) {
  return (
    <parts.Root {...props}>
      {children !== undefined ? children : ({ collapsible }) => (collapsible ? DEFAULT_PARTS : CARD_PARTS)}
    </parts.Root>
  );
}

export const PlanTrigger = parts.Trigger;
/** Holds the icon, title and meta in the trigger's place while the plan isn't `collapsible`. */
export const PlanHeader = parts.Header;
export const PlanIcon = parts.Icon;
export const PlanContent = parts.Content;
export const PlanItemIcon = parts.ItemIcon;
export const PlanOutcomeIcon = parts.OutcomeIcon;

export type PlanTitleProps = ComponentProps<typeof parts.Title>;
const DEFAULT_PLAN_TITLE_CHILDREN: PlanTitleProps["children"] = ({ title }) => title;

/** The `label`, else "Plan", unless you pass children. */
export function PlanTitle({ children = DEFAULT_PLAN_TITLE_CHILDREN, ...props }: PlanTitleProps) {
  return <parts.Title {...props}>{children}</parts.Title>;
}

export type PlanMetaProps = ComponentProps<typeof parts.Meta>;
const DEFAULT_PLAN_META_CHILDREN: PlanMetaProps["children"] = ({ done, total }) => `${done} of ${total}`;

/** How many items are done, as "3 of 5", unless you pass children. */
export function PlanMeta({ children = DEFAULT_PLAN_META_CHILDREN, ...props }: PlanMetaProps) {
  return <parts.Meta {...props}>{children}</parts.Meta>;
}

export type PlanProgressProps = ComponentProps<typeof parts.Progress>;
const DEFAULT_PLAN_PROGRESS_CHILDREN: PlanProgressProps["children"] = ({ value, label }) => (
  <Progress value={value}>
    <ProgressLabel>{label}</ProgressLabel>
    <ProgressTrack>
      <ProgressIndicator />
    </ProgressTrack>
  </Progress>
);

/**
 * A UI SDK Progress of the items done, labeled "3 of 5 steps", unless you pass children. Not in the default parts,
 * whose meta says the same.
 */
export function PlanProgress({ children = DEFAULT_PLAN_PROGRESS_CHILDREN, ...props }: PlanProgressProps) {
  return <parts.Progress {...props}>{children}</parts.Progress>;
}

export type PlanBodyProps = ComponentProps<typeof parts.Body>;
const DEFAULT_PLAN_BODY_CHILDREN: PlanBodyProps["children"] = ({ body, streaming }) => (
  <Markdown source={body} streaming={streaming} />
);

/** The `body` as markdown, above the items, unless you pass children. Rendered only while the plan has one. */
export function PlanBody({ children = DEFAULT_PLAN_BODY_CHILDREN, ...props }: PlanBodyProps) {
  return <parts.Body {...props}>{children}</parts.Body>;
}

export type PlanListProps = ComponentProps<typeof parts.List>;
const DEFAULT_PLAN_LIST_CHILDREN: PlanListProps["children"] = ({ items }) =>
  items.map((item) => <PlanItem key={item.id} value={item.id} />);

/** An item for each of the `items`, unless you pass children. */
export function PlanList({ children = DEFAULT_PLAN_LIST_CHILDREN, ...props }: PlanListProps) {
  return <parts.List {...props}>{children}</parts.List>;
}

export type PlanItemProps = ComponentProps<typeof parts.Item>;

/** The item whose `id` is `value`. Without children, it shows the item's mark, title and description. */
export function PlanItem({ children, ...props }: PlanItemProps) {
  return <parts.Item {...props}>{children !== undefined ? children : DEFAULT_ITEM_PARTS}</parts.Item>;
}

export type PlanItemTitleProps = ComponentProps<typeof parts.ItemTitle>;
const DEFAULT_PLAN_ITEM_TITLE_CHILDREN: PlanItemTitleProps["children"] = ({ title }) => title;

/** The item's `title`, unless you pass children. */
export function PlanItemTitle({ children = DEFAULT_PLAN_ITEM_TITLE_CHILDREN, ...props }: PlanItemTitleProps) {
  return <parts.ItemTitle {...props}>{children}</parts.ItemTitle>;
}

export type PlanItemDescriptionProps = ComponentProps<typeof parts.ItemDescription>;
const DEFAULT_PLAN_ITEM_DESCRIPTION_CHILDREN: PlanItemDescriptionProps["children"] = ({ description }) =>
  description;

/** The item's `description`, unless you pass children. Rendered only while the item has one. */
export function PlanItemDescription({
  children = DEFAULT_PLAN_ITEM_DESCRIPTION_CHILDREN,
  ...props
}: PlanItemDescriptionProps) {
  return <parts.ItemDescription {...props}>{children}</parts.ItemDescription>;
}

export type PlanAcceptProps = ComponentProps<typeof parts.Accept>;

/**
 * Calls `onAccept`. Reads "Accept plan", with a running mark while pending, unless you pass children. Rendered only
 * while `onAccept` is set and the plan isn't accepted.
 */
export function PlanAccept({ children = ACCEPT, ...props }: PlanAcceptProps) {
  return <parts.Accept {...props}>{children}</parts.Accept>;
}

export type PlanOutcomeProps = ComponentProps<typeof parts.Outcome>;

/** "Accepted" with a complete mark, in Accept's place once the plan is accepted, unless you pass children. */
export function PlanOutcome({ children = OUTCOME, ...props }: PlanOutcomeProps) {
  return <parts.Outcome {...props}>{children}</parts.Outcome>;
}

const ACCEPT = (
  <>
    <span data-kind-pending-mark="" data-status-mark="" data-status="running" aria-hidden="true" />
    Accept plan
  </>
);

const OUTCOME = (
  <>
    <PlanOutcomeIcon />
    Accepted
  </>
);

// Shared, so an update to the items doesn't render the default parts' wrappers again.
const DEFAULT_ITEM_PARTS = (
  <>
    <PlanItemIcon />
    <PlanItemTitle />
    <PlanItemDescription />
  </>
);

const SUMMARY = (
  <>
    <PlanIcon />
    <PlanTitle />
    <PlanMeta />
  </>
);

const BODY = (
  <>
    <PlanContent>
      <PlanBody />
      <PlanList />
    </PlanContent>
    <PlanAccept />
    <PlanOutcome />
  </>
);

const DEFAULT_PARTS = (
  <>
    <PlanTrigger>{SUMMARY}</PlanTrigger>
    {BODY}
  </>
);

const CARD_PARTS = (
  <>
    <PlanHeader>{SUMMARY}</PlanHeader>
    {BODY}
  </>
);
