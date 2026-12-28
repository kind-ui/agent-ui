"use client";

import { changeReviewPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps } from "react";
import { Diff, DiffFile, DiffList, DiffSummary } from "./diff.js";
import { FileTree } from "./file-tree.js";

const parts = createParts(changeReviewPrimitive, {
  root: "div",
  header: "div",
  title: "div",
  counts: "span",
  trigger: "button",
  body: "div",
  list: "div",
  diff: "div",
  file: "div",
});

export type ChangeReviewProps = ComponentProps<typeof parts.Root>;

/**
 * A run's changed files: a list with each file's lines added and removed and its change, beside the selected file's
 * Diff, with the run's counts, Keep all and Undo all above it. `]` and `[` select the next and previous file. With
 * `collapsible`, it folds to a header line with Review. Any `children` replace the header and the body.
 */
export function ChangeReview({ children, ...props }: ChangeReviewProps) {
  return <parts.Root {...props}>{children !== undefined ? children : DEFAULT_PARTS}</parts.Root>;
}

export type ChangeReviewHeaderProps = ComponentProps<typeof parts.Header>;

/** A collapsible review's line: its title, counts and Review, unless you pass children. */
export function ChangeReviewHeader({ children = HEADER_PARTS, ...props }: ChangeReviewHeaderProps) {
  return <parts.Header {...props}>{children}</parts.Header>;
}

export type ChangeReviewTitleProps = ComponentProps<typeof parts.Title>;
const DEFAULT_CHANGE_REVIEW_TITLE_CHILDREN: ChangeReviewTitleProps["children"] = ({ text }) => text;

/** "3 files changed", unless you pass children. */
export function ChangeReviewTitle({
  children = DEFAULT_CHANGE_REVIEW_TITLE_CHILDREN,
  ...props
}: ChangeReviewTitleProps) {
  return <parts.Title {...props}>{children}</parts.Title>;
}

export type ChangeReviewCountsProps = ComponentProps<typeof parts.Counts>;
const DEFAULT_CHANGE_REVIEW_COUNTS_CHILDREN: ChangeReviewCountsProps["children"] = ({
  added,
  removed,
  name,
}) => (
  <>
    <span aria-hidden="true">
      {added && <span data-diff-added="">{added}</span>}
      {added && removed && " "}
      {removed && <span data-diff-removed="">{removed}</span>}
    </span>
    <span data-diff-hidden="">{name}</span>
  </>
);

/** "+12 −3", read as "12 additions, 3 deletions", unless you pass children. */
export function ChangeReviewCounts({
  children = DEFAULT_CHANGE_REVIEW_COUNTS_CHILDREN,
  ...props
}: ChangeReviewCountsProps) {
  return <parts.Counts {...props}>{children}</parts.Counts>;
}

export type ChangeReviewTriggerProps = ComponentProps<typeof parts.Trigger>;
const DEFAULT_CHANGE_REVIEW_TRIGGER_CHILDREN: ChangeReviewTriggerProps["children"] = ({ text }) => text;

/** Review, which shows or folds the files, unless you pass children. */
export function ChangeReviewTrigger({
  children = DEFAULT_CHANGE_REVIEW_TRIGGER_CHILDREN,
  ...props
}: ChangeReviewTriggerProps) {
  return <parts.Trigger {...props}>{children}</parts.Trigger>;
}

export type ChangeReviewBodyProps = ComponentProps<typeof parts.Body>;

/** The list beside the Diff, unless you pass children; a collapsible review shows it while expanded. */
export function ChangeReviewBody({ children = BODY_PARTS, ...props }: ChangeReviewBodyProps) {
  return <parts.Body {...props}>{children}</parts.Body>;
}

export type ChangeReviewListProps = ComponentProps<typeof parts.List>;
const DEFAULT_CHANGE_REVIEW_LIST_CHILDREN: ChangeReviewListProps["children"] = (tree) => (
  <FileTree {...tree} />
);

/** The changed files as a File Tree, unless you pass children. Pressing a file, or Enter on it, selects it. */
export function ChangeReviewList({
  children = DEFAULT_CHANGE_REVIEW_LIST_CHILDREN,
  ...props
}: ChangeReviewListProps) {
  return <parts.List {...props}>{children}</parts.List>;
}

export type ChangeReviewDiffProps = ComponentProps<typeof parts.Diff>;
const DEFAULT_CHANGE_REVIEW_DIFF_CHILDREN: ChangeReviewDiffProps["children"] = ({ current, ...diff }) => (
  <Diff {...diff}>
    <DiffSummary />
    {current !== null && (
      <ChangeReviewFile key={current} value={current}>
        <DiffList>{() => <DiffFile value={current} />}</DiffList>
      </ChangeReviewFile>
    )}
  </Diff>
);

/**
 * A Diff of every file that renders only the selected one, under its summary, unless you pass children. Keep all
 * and Undo all act on every file, shown or not.
 */
export function ChangeReviewDiff({
  children = DEFAULT_CHANGE_REVIEW_DIFF_CHILDREN,
  ...props
}: ChangeReviewDiffProps) {
  return <parts.Diff {...props}>{children}</parts.Diff>;
}

/**
 * Holds the selected file, keyed by its path in `value`. When `]` or `[` replaces it while focus is inside, focus
 * moves to the new file's row.
 */
export const ChangeReviewFile = parts.File;

const HEADER_PARTS = (
  <>
    <ChangeReviewTitle /> <ChangeReviewCounts /> <ChangeReviewTrigger />
  </>
);

const BODY_PARTS = (
  <>
    <ChangeReviewList />
    <ChangeReviewDiff />
  </>
);

const DEFAULT_PARTS = (
  <>
    <ChangeReviewHeader />
    <ChangeReviewBody />
  </>
);
