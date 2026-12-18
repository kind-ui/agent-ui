"use client";

import { changeReviewPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps } from "react";
import { Diff, DiffFile, DiffList, DiffSummary } from "./diff.js";
import { FileTree } from "./file-tree.js";

const parts = createParts(changeReviewPrimitive, {
  root: "div",
  list: "div",
  diff: "div",
  file: "div",
});

export type ChangeReviewProps = ComponentProps<typeof parts.Root>;

/**
 * A run's changed files: a list with each file's lines added and removed and its change, beside the selected file's
 * Diff, with the run's counts, Keep all and Undo all above it. `]` and `[` select the next and previous file. Any
 * `children` replace the list and the Diff.
 */
export function ChangeReview({ children, ...props }: ChangeReviewProps) {
  return <parts.Root {...props}>{children !== undefined ? children : DEFAULT_PARTS}</parts.Root>;
}

export type ChangeReviewListProps = ComponentProps<typeof parts.List>;

/** The changed files as a File Tree, unless you pass children. Pressing a file, or Enter on it, selects it. */
export function ChangeReviewList({
  children = (tree) => <FileTree {...tree} />,
  ...props
}: ChangeReviewListProps) {
  return <parts.List {...props}>{children}</parts.List>;
}

export type ChangeReviewDiffProps = ComponentProps<typeof parts.Diff>;

/**
 * A Diff of every file that renders only the selected one, under its summary, unless you pass children. Keep all
 * and Undo all act on every file, shown or not.
 */
export function ChangeReviewDiff({
  children = ({ current, ...diff }) => (
    <Diff {...diff}>
      <DiffSummary />
      {current !== null && (
        <ChangeReviewFile key={current} value={current}>
          <DiffList>{() => <DiffFile value={current} />}</DiffList>
        </ChangeReviewFile>
      )}
    </Diff>
  ),
  ...props
}: ChangeReviewDiffProps) {
  return <parts.Diff {...props}>{children}</parts.Diff>;
}

/**
 * Holds the selected file, keyed by its path in `value`. When `]` or `[` replaces it while focus is inside, focus
 * moves to the new file's row.
 */
export const ChangeReviewFile = parts.File;

const DEFAULT_PARTS = (
  <>
    <ChangeReviewList />
    <ChangeReviewDiff />
  </>
);
