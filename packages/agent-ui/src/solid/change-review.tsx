import { changeReviewPrimitive } from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { omit, Show } from "solid-js";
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
export function ChangeReview(props: ChangeReviewProps) {
  return <parts.Root {...omit(props, "children")}>{props.children ?? <DefaultParts />}</parts.Root>;
}

export type ChangeReviewHeaderProps = ComponentProps<typeof parts.Header>;

/** A collapsible review's line: its title, counts and Review, unless you pass children. */
export function ChangeReviewHeader(props: ChangeReviewHeaderProps) {
  return <parts.Header {...omit(props, "children")}>{props.children ?? <HeaderParts />}</parts.Header>;
}

export type ChangeReviewTitleProps = ComponentProps<typeof parts.Title>;

/** "3 files changed", unless you pass children. */
export function ChangeReviewTitle(props: ChangeReviewTitleProps) {
  return <parts.Title {...omit(props, "children")}>{props.children ?? ((state) => state.text)}</parts.Title>;
}

const counts = (state: { added: string; removed: string; name: string }): JSX.Element => (
  <>
    <span aria-hidden="true">
      <Show when={state.added}>
        <span data-diff-added="">{state.added}</span>
      </Show>
      <Show when={state.added && state.removed}> </Show>
      <Show when={state.removed}>
        <span data-diff-removed="">{state.removed}</span>
      </Show>
    </span>
    <span data-diff-hidden="">{state.name}</span>
  </>
);

export type ChangeReviewCountsProps = ComponentProps<typeof parts.Counts>;

/** "+12 −3", read as "12 additions, 3 deletions", unless you pass children. */
export function ChangeReviewCounts(props: ChangeReviewCountsProps) {
  return <parts.Counts {...omit(props, "children")}>{props.children ?? counts}</parts.Counts>;
}

export type ChangeReviewTriggerProps = ComponentProps<typeof parts.Trigger>;

/** Review, which shows or folds the files, unless you pass children. */
export function ChangeReviewTrigger(props: ChangeReviewTriggerProps) {
  return (
    <parts.Trigger {...omit(props, "children")}>{props.children ?? ((state) => state.text)}</parts.Trigger>
  );
}

export type ChangeReviewBodyProps = ComponentProps<typeof parts.Body>;

/** The list beside the Diff, unless you pass children; a collapsible review shows it while expanded. */
export function ChangeReviewBody(props: ChangeReviewBodyProps) {
  return <parts.Body {...omit(props, "children")}>{props.children ?? <BodyParts />}</parts.Body>;
}

export type ChangeReviewListProps = ComponentProps<typeof parts.List>;

/** The changed files as a File Tree, unless you pass children. Pressing a file, or Enter on it, selects it. */
export function ChangeReviewList(props: ChangeReviewListProps) {
  return (
    <parts.List {...omit(props, "children")}>
      {props.children ??
        ((tree) => (
          <FileTree
            entries={tree.entries}
            value={tree.value}
            expanded={tree.expanded}
            label={tree.label}
            onValueChange={tree.onValueChange}
            onExpandedChange={tree.onExpandedChange}
            motion={tree.motion}
          />
        ))}
    </parts.List>
  );
}

export type ChangeReviewDiffProps = ComponentProps<typeof parts.Diff>;

/**
 * A Diff of every file that renders only the selected one, under its summary, unless you pass children. Keep all
 * and Undo all act on every file, shown or not.
 */
export function ChangeReviewDiff(props: ChangeReviewDiffProps) {
  return (
    <parts.Diff {...omit(props, "children")}>
      {props.children ??
        ((diff) => (
          <Diff
            files={diff.files}
            label={diff.label}
            open={diff.open}
            onOpenChange={diff.onOpenChange}
            onKeep={diff.onKeep}
            onUndo={diff.onUndo}
            perChange={diff.perChange}
            view={diff.view}
            onViewChange={diff.onViewChange}
            highlight={diff.highlight}
            keepLabel={diff.keepLabel}
            undoLabel={diff.undoLabel}
            agentConfirm={diff.agentConfirm}
            motion={diff.motion}
          >
            <DiffSummary />
            <Show when={diff.current} keyed>
              {(current) => (
                <ChangeReviewFile value={current}>
                  <DiffList>
                    <DiffFile value={current} />
                  </DiffList>
                </ChangeReviewFile>
              )}
            </Show>
          </Diff>
        ))}
    </parts.Diff>
  );
}

/**
 * Holds the selected file, keyed by its path in `value`. When `]` or `[` replaces it while focus is inside, focus
 * moves to the new file's row.
 */
export const ChangeReviewFile = parts.File;

function HeaderParts() {
  return (
    <>
      <ChangeReviewTitle /> <ChangeReviewCounts /> <ChangeReviewTrigger />
    </>
  );
}

function BodyParts() {
  return (
    <>
      <ChangeReviewList />
      <ChangeReviewDiff />
    </>
  );
}

function DefaultParts() {
  return (
    <>
      <ChangeReviewHeader />
      <ChangeReviewBody />
    </>
  );
}
