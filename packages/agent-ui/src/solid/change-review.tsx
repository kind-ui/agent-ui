import { changeReviewPrimitive } from "@kind-ui/agent-ui/core";
import type { ComponentProps } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { omit, Show } from "solid-js";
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
export function ChangeReview(props: ChangeReviewProps) {
  return <parts.Root {...omit(props, "children")}>{props.children ?? <DefaultParts />}</parts.Root>;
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

function DefaultParts() {
  return (
    <>
      <ChangeReviewList />
      <ChangeReviewDiff />
    </>
  );
}
