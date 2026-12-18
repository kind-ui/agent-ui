import {
  type ChangeReviewDiffState,
  type ChangeReviewListState,
  changeReviewPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, h } from "vue";
import { Diff, DiffFile, DiffList, DiffSummary } from "./diff.js";
import { FileTree } from "./file-tree.js";

const parts = createParts(changeReviewPrimitive, {
  root: "div",
  list: "div",
  diff: "div",
  file: "div",
});

// A part that fills an empty default slot from its state.
const withDefault = <Part>(part: Part, name: string, fill: (state: never) => unknown) =>
  defineComponent({
    name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () =>
        h(part as never, attrs, {
          ...slots,
          default: slots.default ?? (({ state }: { state: never }) => fill(state)),
        });
    },
  }) as unknown as Part;

/**
 * Holds the selected file, keyed by its path in `value`. When `]` or `[` replaces it while focus is inside, focus
 * moves to the new file's row.
 */
export const ChangeReviewFile = parts.File;

// The slot's state is a proxy that lists no keys, so the File Tree's and the Diff's props are read one by one.
/** The changed files as a File Tree, unless you fill the default slot. Pressing a file, or Enter on it, selects it. */
export const ChangeReviewList = withDefault(parts.List, "ChangeReviewList", (state: ChangeReviewListState) =>
  h(FileTree, {
    entries: state.entries,
    value: state.value,
    expanded: state.expanded,
    label: state.label,
    onValueChange: state.onValueChange,
    onExpandedChange: state.onExpandedChange,
    motion: state.motion,
  }),
);

/**
 * A Diff of every file that renders only the selected one, under its summary, unless you fill the default slot. Keep
 * all and Undo all act on every file, shown or not.
 */
export const ChangeReviewDiff = withDefault(
  parts.Diff,
  "ChangeReviewDiff",
  (state: ChangeReviewDiffState) => {
    const { current } = state;
    return h(
      Diff,
      {
        files: state.files,
        label: state.label,
        open: state.open,
        onOpenChange: state.onOpenChange,
        onKeep: state.onKeep,
        onUndo: state.onUndo,
        perChange: state.perChange,
        highlight: state.highlight,
        keepLabel: state.keepLabel,
        undoLabel: state.undoLabel,
        agentConfirm: state.agentConfirm,
        motion: state.motion,
      },
      () => [
        h(DiffSummary),
        current !== null
          ? h(ChangeReviewFile, { key: current, value: current }, () =>
              h(DiffList, null, () => h(DiffFile, { value: current })),
            )
          : null,
      ],
    );
  },
);

const defaultParts = () => [h(ChangeReviewList), h(ChangeReviewDiff)];

/**
 * A run's changed files: a list with each file's lines added and removed and its change, beside the selected file's
 * Diff, with the run's counts, Keep all and Undo all above it. `]` and `[` select the next and previous file. A
 * default slot replaces the list and the Diff.
 */
export const ChangeReview = defineComponent({
  name: "ChangeReview",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () => h(parts.Root, attrs, { ...slots, default: slots.default ?? defaultParts });
  },
}) as unknown as typeof parts.Root;
