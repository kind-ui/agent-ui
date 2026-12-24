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
  header: "div",
  title: "div",
  counts: "span",
  trigger: "button",
  body: "div",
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

/** "3 files changed", unless you fill the default slot. */
export const ChangeReviewTitle = withDefault(
  parts.Title,
  "ChangeReviewTitle",
  (state: { text: string }) => state.text,
);

/** "+12 −3", read as "12 additions, 3 deletions", unless you fill the default slot. */
export const ChangeReviewCounts = withDefault(
  parts.Counts,
  "ChangeReviewCounts",
  (state: { added: string; removed: string; name: string }) => {
    const { added, removed } = state;
    return [
      h("span", { "aria-hidden": "true" }, [
        added ? h("span", { "data-diff-added": "" }, added) : null,
        added && removed ? " " : null,
        removed ? h("span", { "data-diff-removed": "" }, removed) : null,
      ]),
      h("span", { "data-diff-hidden": "" }, state.name),
    ];
  },
);

/** Review, which shows or folds the files, unless you fill the default slot. */
export const ChangeReviewTrigger = withDefault(
  parts.Trigger,
  "ChangeReviewTrigger",
  (state: { text: string }) => state.text,
);

/** A collapsible review's line: its title, counts and Review, unless you fill the default slot. */
export const ChangeReviewHeader = withDefault(parts.Header, "ChangeReviewHeader", () => [
  h(ChangeReviewTitle),
  " ",
  h(ChangeReviewCounts),
  " ",
  h(ChangeReviewTrigger),
]);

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
        view: state.view,
        onViewChange: state.onViewChange,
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

/** The list beside the Diff, unless you fill the default slot; a collapsible review shows it while expanded. */
export const ChangeReviewBody = withDefault(parts.Body, "ChangeReviewBody", () => [
  h(ChangeReviewList),
  h(ChangeReviewDiff),
]);

const defaultParts = () => [h(ChangeReviewHeader), h(ChangeReviewBody)];

/**
 * A run's changed files: a list with each file's lines added and removed and its change, beside the selected file's
 * Diff, with the run's counts, Keep all and Undo all above it. `]` and `[` select the next and previous file. With
 * `collapsible`, it folds to a header line with Review. A default slot replaces the header and the body.
 */
export const ChangeReview = defineComponent({
  name: "ChangeReview",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () => h(parts.Root, attrs, { ...slots, default: slots.default ?? defaultParts });
  },
}) as unknown as typeof parts.Root;
