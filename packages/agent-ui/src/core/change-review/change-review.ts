import {
  type ChangeDetails,
  createChange,
  createFocusRecovery,
  type SlotDefinition,
  selects,
} from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import type { DiffFile, FileTreeEntry } from "../../types/index.js";
import type { Highlight } from "../code-block/code-block.js";
import { definePrimitive } from "../define-primitive.js";
import type { DiffOpenReason, DiffOptions, DiffViewReason } from "../diff/diff.js";
import { fileRows } from "../diff/rows.js";
import { type DiffView, diffView } from "../diff/table.js";
import { diffCountsName } from "../diff/view.js";
import type { FileTreeExpandedChangeReason, FileTreeValueChangeReason } from "../file-tree/file-tree.js";
import { cached, memo } from "../memo.js";
import type { MotionMode } from "../motion/index.js";
import { parentFolders, pathItems, treeValues } from "../tree.js";

/**
 * `"item-press"`: a press, or Enter, on a file in the list. `"shortcut"`: `]` or `[`. `"imperative"`: an `api` call,
 * like an agent's.
 */
export type ChangeReviewSelectedChangeReason = "item-press" | "shortcut" | "imperative";

/** `"trigger-press"`: Review. `"escape-key"`: Escape inside the files. `"imperative"`: an `api` call, like an agent's. */
export type ChangeReviewExpandedChangeReason = "trigger-press" | "escape-key" | "imperative";

export type ChangeReviewOptions = {
  /** The changed files, from a turn (`turnChanges`), git or a pull request. Only the selected one's lines render. */
  files?: DiffFile[];
  /**
   * Names the region.
   * @default "Review changes"
   */
  label?: string;
  /** The selected file's path. Passing it controls it: change it in `onSelectedChange`. */
  selected?: string | null;
  /**
   * The selected file at first, when `selected` isn't passed. Without one, or with a path that isn't in `files`, the
   * list's first file shows.
   * @default null
   */
  defaultSelected?: string | null;
  /** Called when a press in the list, `]`, `[` or `select` selects another file, with why. */
  onSelectedChange?: (path: string, details: ChangeDetails<ChangeReviewSelectedChangeReason>) => void;
  /**
   * Folds the review to one line, "3 files changed +12 −3" with Review, which shows the files below it. Escape inside
   * them folds it again, and focus returns to Review. For a turn's changes under its answer.
   * @default false
   */
  collapsible?: boolean;
  /**
   * Shows only the header line, "3 files changed +12 −3", with no Review button and no files: a summary for a
   * place where the files show elsewhere, like a list of turns linking to their review. Wins over `collapsible`.
   * @default false
   */
  summaryOnly?: boolean;
  /** Whether a collapsible review shows its files. Passing it controls it: change it in `onExpandedChange`. */
  expanded?: boolean;
  /**
   * Whether a collapsible review shows its files at first, when `expanded` isn't passed.
   * @default false
   */
  defaultExpanded?: boolean;
  /** Called when Review, Escape or `expand` and `collapse` show or fold a collapsible review's files, with why. */
  onExpandedChange?: (expanded: boolean, details: ChangeDetails<ChangeReviewExpandedChangeReason>) => void;
  /** Offers Keep on each file and change, and Keep all, as Diff's `onKeep` does. */
  onKeep?: DiffOptions["onKeep"];
  /** Offers Undo, as Diff's `onUndo` does. Undo all asks first, in place. */
  onUndo?: DiffOptions["onUndo"];
  /**
   * Whether each change of a file with several has its own Keep and Undo.
   * @default true
   */
  perChange?: boolean;
  /** How the Diff shows its lines: split or unified, wrapped, whitespace ignored. Save it to keep a person's choice. */
  view?: DiffView;
  /** @default { layout: "unified", wrap: false, ignoreWhitespace: false } */
  defaultView?: DiffView;
  onViewChange?: (view: Required<DiffView>, details: ChangeDetails<DiffViewReason>) => void;
  /** Resolves colored tokens for the lines in view of the selected file, as Diff's does. */
  highlight?: Highlight;
  /** @default "Keep" */
  keepLabel?: string;
  /** @default "Undo" */
  undoLabel?: string;
  /**
   * Whether an agent needs a person to confirm the Diff's actions while Undo is offered.
   * @default true
   */
  agentConfirm?: boolean;
  /**
   * How much the list and the Diff animate. `"auto"` follows `prefers-reduced-motion`.
   * @default "auto"
   */
  motion?: MotionMode;
};

export type ChangeReviewState = {
  /** The `label`, else "Review changes". */
  label: string;
  /** The `files`, handed to the Diff. */
  files: DiffFile[];
  perChange: boolean;
  highlight: Highlight | undefined;
  keepLabel: string | undefined;
  undoLabel: string | undefined;
  agentConfirm: boolean;
  /** The files' paths in the list's order: folders first, then by name. */
  paths: readonly string[];
  /** The list's rows: each file's path, status and added and removed lines. */
  entries: FileTreeEntry[];
  /** The `selected` path, which may name no file. */
  selected: string | null;
  /** The file that shows: the selected one, else the list's first. */
  current: string | null;
  /** The list's open folders: every folder, unless a person closed it. */
  folders: string[];
  /** Whether the review folds to its header, with Review to show it. */
  collapsible: boolean;
  /** Whether the review shows only its header. */
  summaryOnly: boolean;
  /** Whether a collapsible review shows its files. */
  expanded: boolean;
  /** "3 files changed", the header's title. */
  title: string;
  /** "+12 −3", the header's counts, and "12 additions, 3 deletions" for screen readers. */
  counts: { added: string; removed: string; name: string };
  /** How the Diff shows its lines, which outlasts a fold. */
  view: Required<DiffView>;
  /** The files a person closed in the Diff. */
  closed: readonly string[];
  canKeep: boolean;
  canUndo: boolean;
  motion: MotionMode;
};

/** What the list part hands its File Tree: pass every key to it. */
export type ChangeReviewListState = {
  entries: FileTreeEntry[];
  value: string | null;
  expanded: string[];
  label: string;
  onValueChange: (value: string | null, details: ChangeDetails<FileTreeValueChangeReason>) => void;
  onExpandedChange: (expanded: string[], details: ChangeDetails<FileTreeExpandedChangeReason>) => void;
  motion: MotionMode;
};

/** What the diff part hands its Diff, beside `current`: pass the rest to it, and render only `current`'s file. */
export type ChangeReviewDiffState = {
  /** The file that shows, which the Diff's list renders alone. */
  current: string | null;
  files: DiffFile[];
  label: string;
  open: string[];
  onOpenChange: (open: string[], details: ChangeDetails<DiffOpenReason>) => void;
  onKeep: DiffOptions["onKeep"];
  onUndo: DiffOptions["onUndo"];
  view: Required<DiffView>;
  onViewChange: (view: DiffView, details: ChangeDetails<DiffViewReason>) => void;
  perChange: boolean;
  highlight: Highlight | undefined;
  keepLabel: string | undefined;
  undoLabel: string | undefined;
  agentConfirm: boolean;
  motion: MotionMode;
};

export type ChangeReviewApi = {
  getView: () => Required<DiffView>;
  setView: (view: DiffView) => boolean;
  /** The file that shows: the selected one, else the list's first. */
  getSelected: () => string | null;
  /** The files' paths, in the list's order. */
  getPaths: () => readonly string[];
  /** Selects a file. Returns `false` for a path that isn't a file in the list, or a refused change. */
  select: (path: string) => boolean;
  /** Selects the next file in the list, after the last the first. Offered while there are several. */
  readonly next: (() => boolean) | undefined;
  /** Selects the previous file in the list, before the first the last. Offered while there are several. */
  readonly previous: (() => boolean) | undefined;
  /** Whether a collapsible review shows its files; always `true` for one that isn't collapsible. */
  isExpanded: () => boolean;
  /** Shows or folds a collapsible review's files. Returns `false` for one that isn't collapsible, or a refused change. */
  setExpanded: (expanded: boolean) => boolean;
  /** Shows a folded review's files. Offered while it's folded. */
  readonly expand: (() => boolean) | undefined;
  /** Folds a collapsible review's files. Offered while they show. */
  readonly collapse: (() => boolean) | undefined;
  /** `]` selects the next file and `[` the previous one. Called by the root. */
  keydown: (event: KeyboardEvent) => void;
  /** Review shows or folds the files. Called by the trigger. */
  toggle: (event?: Event) => void;
  /** Escape folds a collapsible review. Called by the body. */
  escape: (event: KeyboardEvent) => void;
  listState: (state: ChangeReviewState) => ChangeReviewListState;
  diffState: (state: ChangeReviewState) => ChangeReviewDiffState;
  recovery: ReturnType<typeof createFocusRecovery>;
};

type FileProps = { value: string };

type Slot<
  Props extends object = BaseSlotProps,
  Public extends object = Record<never, never>,
> = SlotDefinition<ChangeReviewState, ChangeReviewApi, Props, Public>;

type Text = { text: string };

type ChangeReviewSlots = {
  root: Slot;
  header: Slot;
  title: Slot<BaseSlotProps, Text>;
  counts: Slot<BaseSlotProps, ChangeReviewState["counts"]>;
  trigger: Slot<BaseSlotProps, Text>;
  body: Slot;
  list: Slot<BaseSlotProps, ChangeReviewListState>;
  diff: Slot<BaseSlotProps, ChangeReviewDiffState>;
  file: Slot<FileProps & BaseSlotProps>;
};

// The header and Review read no file.
const outside = selects<ChangeReviewState, ChangeReviewApi, BaseSlotProps>({
  folders: [],
  closed: [],
  current: [],
  selected: [],
  files: [],
});

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ChangeReviewPrimitive = ReturnType<
  typeof definePrimitive<ChangeReviewOptions, ChangeReviewState, ChangeReviewApi, ChangeReviewSlots>
>;

const noFiles: DiffFile[] = [];

const entryOf = (file: DiffFile): FileTreeEntry => {
  const rows = fileRows(file);
  const change = file.status ?? rows.file.status ?? (file.oldPath ? "renamed" : "modified");
  // A streaming file's counts are still growing, as Diff leaves them out.
  return file.streaming
    ? { path: file.path, change }
    : { path: file.path, change, additions: rows.added, deletions: rows.removed };
};

// A row keeps its object while the host keeps its file, so the list renders only rows that changed.
const entryCache = new WeakMap<DiffFile, FileTreeEntry>();
const listCache = new WeakMap<DiffFile[], FileTreeEntry[]>();
const orderCache = new WeakMap<FileTreeEntry[], readonly string[]>();
const listOf = (files: DiffFile[]) =>
  cached(listCache, files, () => {
    const seen = new Set<string>();
    return files.flatMap((file) => {
      if (seen.has(file.path)) return [];
      seen.add(file.path);
      return [cached(entryCache, file, entryOf)];
    });
  });
const orderOf = (list: FileTreeEntry[]) => cached(orderCache, list, () => treeValues(pathItems(list)).leaves);

const currentOf = (paths: readonly string[], selected: string | null) =>
  selected !== null && paths.includes(selected) ? selected : (paths[0] ?? null);

const foldersOf = (paths: readonly string[]) => [...new Set(paths.flatMap(parentFolders))];

const countsCache = new WeakMap<FileTreeEntry[], { title: string; counts: ChangeReviewState["counts"] }>();
const countsOf = (entries: FileTreeEntry[]) =>
  cached(countsCache, entries, () => {
    const added = entries.reduce((sum, entry) => sum + (entry.additions ?? 0), 0);
    const removed = entries.reduce((sum, entry) => sum + (entry.deletions ?? 0), 0);
    const count = entries.length;
    return {
      title: `${count.toLocaleString("en-US")} ${count === 1 ? "file" : "files"} changed`,
      counts: {
        added: added > 0 ? `+${added.toLocaleString("en-US")}` : "",
        removed: removed > 0 ? `\u2212${removed.toLocaleString("en-US")}` : "",
        name: diffCountsName(added, removed),
      },
    };
  });

const presentation = (options: ChangeReviewOptions) => {
  const files = options.files ?? noFiles;
  const entries = listOf(files);
  return {
    ...countsOf(entries),
    collapsible: options.collapsible ?? false,
    summaryOnly: options.summaryOnly ?? false,
    label: options.label ?? "Review changes",
    files,
    perChange: options.perChange ?? true,
    highlight: options.highlight,
    keepLabel: options.keepLabel,
    undoLabel: options.undoLabel,
    agentConfirm: options.agentConfirm ?? true,
    entries,
    paths: orderOf(entries),
    canKeep: options.onKeep !== undefined,
    canUndo: options.onUndo !== undefined,
    motion: options.motion ?? "auto",
  };
};

export const changeReviewPrimitive: ChangeReviewPrimitive = definePrimitive<
  ChangeReviewOptions,
  ChangeReviewState,
  ChangeReviewApi,
  ChangeReviewSlots
>({
  name: "kind-change-review",
  options: {
    files: "value",
    label: "string",
    selected: "value",
    defaultSelected: "value",
    onSelectedChange: "callback",
    collapsible: "boolean",
    summaryOnly: "boolean",
    expanded: "boolean",
    defaultExpanded: "boolean",
    onExpandedChange: "callback",
    onKeep: "action",
    onUndo: "action",
    perChange: "boolean",
    view: "value",
    defaultView: "value",
    onViewChange: "callback",
    highlight: "value",
    keepLabel: "string",
    undoLabel: "string",
    agentConfirm: "boolean",
    motion: "string",
  },
  state: (options) => {
    const shown = presentation(options);
    const selected = options.selected ?? options.defaultSelected ?? null;
    return {
      ...shown,
      selected,
      current: currentOf(shown.paths, selected),
      folders: foldersOf(shown.paths),
      expanded: options.expanded ?? options.defaultExpanded ?? false,
      view: diffView(options.view ?? options.defaultView),
      closed: [],
    };
  },
  sync: (options) => ({
    ...presentation(options),
    ...(options.selected !== undefined && { selected: options.selected }),
    ...(options.expanded !== undefined && { expanded: options.expanded }),
    ...(options.view !== undefined && { view: diffView(options.view) }),
  }),
  controlled: ["selected", "expanded", "view"],
  api: (context) => {
    const { store } = context;
    const change = createChange(context);
    const seen = new Set(store.get().folders);

    // The shown file follows the selection and the files. Folders open as they arrive, and the folders holding a
    // newly shown file open, so the list always shows its row. A folder whose files left is forgotten, so it opens
    // again if it comes back, and the open list names only folders the File Tree has.
    store.subscribe(() => {
      const state = store.get();
      const current = currentOf(state.paths, state.selected);
      const folders = new Set(foldersOf(state.paths));
      for (const folder of seen) if (!folders.has(folder)) seen.delete(folder);
      const arrived = [...folders].filter((folder) => !seen.has(folder));
      for (const folder of arrived) seen.add(folder);
      const reveal = current !== state.current && current !== null ? parentFolders(current) : [];
      const kept = state.folders.filter((folder) => folders.has(folder));
      const opened = [...new Set([...arrived, ...reveal])].filter((folder) => !kept.includes(folder));
      const open = opened.length > 0 || kept.length < state.folders.length ? [...kept, ...opened] : undefined;
      if (current === state.current && !open) return;
      store.set({ current, ...(open && { folders: open }) });
    });

    const select = (path: string, reason: ChangeReviewSelectedChangeReason, event?: Event) => {
      const state = store.get();
      if (!state.paths.includes(path)) return false;
      return path === state.current || change("selected", path, event ? { reason, event } : { reason });
    };
    const step = (by: 1 | -1, event?: KeyboardEvent) => {
      const { paths, current } = store.get();
      const at = current === null ? -1 : paths.indexOf(current);
      const path = paths[(at + by + paths.length) % paths.length] as string;
      return select(path, event ? "shortcut" : "imperative", event);
    };
    const several = () => store.get().paths.length > 1 && !store.get().summaryOnly;
    const setExpanded = (expanded: boolean, reason: ChangeReviewExpandedChangeReason, event?: Event) => {
      const state = store.get();
      if (!state.collapsible || state.summaryOnly) return false;
      return (
        expanded === state.expanded || change("expanded", expanded, event ? { reason, event } : { reason })
      );
    };

    // A folder's press only opens or closes it, and a refused file keeps the shown one: both cancel the File Tree's
    // change, which writes its selection back.
    const onValueChange: ChangeReviewListState["onValueChange"] = (value, details) => {
      if (value === null || !select(value, "item-press", details.event)) details.cancel();
    };
    const onExpandedChange: ChangeReviewListState["onExpandedChange"] = (folders) => store.set({ folders });
    const listState = memo(
      (entries: FileTreeEntry[], current: string | null, expanded: string[], motion: MotionMode) => ({
        entries,
        value: current,
        expanded,
        label: "Changed files",
        onValueChange,
        onExpandedChange,
        motion,
      }),
    );

    const onOpenChange: ChangeReviewDiffState["onOpenChange"] = (open) =>
      store.set({ closed: store.get().paths.filter((path) => !open.includes(path)) });
    const setView = (view: DiffView, details: { reason: DiffViewReason; event?: Event }) => {
      const next = diffView({ ...store.get().view, ...view });
      if (next === diffView(store.get().view)) return false;
      // A copy, as Diff gives its host.
      const given = { ...next };
      const accepted = change("view", given, details);
      if (store.get().view === given) store.set({ view: next });
      return accepted;
    };
    // The Diff shows the review's view, so it keeps no change the review's owner refused or hasn't taken.
    const onViewChange: ChangeReviewDiffState["onViewChange"] = (view, { reason, event, cancel }) => {
      setView(view, event ? { reason, event } : { reason });
      if (diffView(store.get().view) !== diffView(view)) cancel();
    };
    // The Diff calls the host's own handlers, so it locks, settles and announces as it does on its own.
    const onKeep: NonNullable<ChangeReviewDiffState["onKeep"]> = (target, details) =>
      context.options().onKeep?.(target, details);
    const onUndo: NonNullable<ChangeReviewDiffState["onUndo"]> = (target, details) =>
      context.options().onUndo?.(target, details);
    const openOf = memo((paths: readonly string[], closed: readonly string[]) =>
      paths.filter((path) => !closed.includes(path)),
    );
    const diffState = memo(
      (
        current: string | null,
        files: DiffFile[],
        open: string[],
        canKeep: boolean,
        canUndo: boolean,
        perChange: boolean,
        view: Required<DiffView>,
        highlight: Highlight | undefined,
        keepLabel: string | undefined,
        undoLabel: string | undefined,
        agentConfirm: boolean,
        motion: MotionMode,
      ): ChangeReviewDiffState => ({
        current,
        files,
        label: "Changes",
        open,
        onOpenChange,
        onKeep: canKeep ? onKeep : undefined,
        onUndo: canUndo ? onUndo : undefined,
        perChange,
        view,
        onViewChange,
        highlight,
        keepLabel,
        undoLabel,
        agentConfirm,
        motion,
      }),
    );

    return {
      getSelected: () => store.get().current,
      getView: () => ({ ...store.get().view }),
      setView: (view) => setView(view, { reason: "imperative" }),
      getPaths: () => store.get().paths,
      select: (path) => select(path, "imperative"),
      get next() {
        return several() ? () => step(1) : undefined;
      },
      get previous() {
        return several() ? () => step(-1) : undefined;
      },
      isExpanded: () => !store.get().summaryOnly && (!store.get().collapsible || store.get().expanded),
      setExpanded: (expanded) => setExpanded(expanded, "imperative"),
      get expand() {
        const { collapsible, summaryOnly, expanded } = store.get();
        return collapsible && !summaryOnly && !expanded ? () => setExpanded(true, "imperative") : undefined;
      },
      get collapse() {
        const { collapsible, expanded } = store.get();
        return collapsible && expanded ? () => setExpanded(false, "imperative") : undefined;
      },
      toggle: (event) => {
        setExpanded(!store.get().expanded, "trigger-press", event);
      },
      escape: (event) => {
        if (event.key !== "Escape" || event.defaultPrevented || !store.get().collapsible) return;
        event.preventDefault();
        setExpanded(false, "escape-key", event);
      },
      keydown: (event) => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
        if ((event.key !== "]" && event.key !== "[") || !several()) return;
        // A bracket typed in a comment stays text.
        const target = event.target as HTMLElement;
        if (target.isContentEditable || target.matches("textarea, input")) return;
        event.preventDefault();
        step(event.key === "]" ? 1 : -1, event);
      },
      listState: (state) => listState(state.entries, state.current, state.folders, state.motion),
      diffState: (state) =>
        diffState(
          state.current,
          state.files,
          openOf(state.paths, state.closed),
          state.canKeep,
          state.canUndo,
          state.perChange,
          state.view,
          state.highlight,
          state.keepLabel,
          state.undoLabel,
          state.agentConfirm,
          state.motion,
        ),
      // `]` or `[` inside the Diff replaces the file holding focus, so focus moves to the new file's row; folding the
      // review moves it to Review.
      recovery: createFocusRecovery({
        fallback: () => {
          const { current, collapsible, expanded } = store.get();
          if (collapsible && !expanded) return context.element("trigger") ?? undefined;
          const file = current === null ? null : context.element("file", current);
          return file?.querySelector<HTMLElement>('[data-slot$="diff-file-trigger"]') ?? undefined;
        },
      }),
    };
  },
  slots: (slot) => ({
    root: slot({
      selects: selects<ChangeReviewState, ChangeReviewApi, BaseSlotProps>({ folders: [], closed: [] }),
      role: "region",
      attrs: (state) => ({
        "aria-label": state.label,
        "aria-keyshortcuts": state.paths.length > 1 && !state.summaryOnly ? "] [" : undefined,
        "data-change-review-part": "root",
        "data-collapsible": state.collapsible ? "" : undefined,
        "data-expanded": state.collapsible && state.expanded ? "" : undefined,
        "data-summary-only": state.summaryOnly ? "" : undefined,
        "data-motion": state.motion,
      }),
      on: { keydown: (event, { api }) => api.keydown(event as KeyboardEvent) },
    }),
    header: slot({
      selects: outside,
      present: (state) => state.collapsible || state.summaryOnly,
      attrs: () => ({ "data-change-review-part": "header" }),
    }),
    title: slot<BaseSlotProps, Text>({
      selects: outside,
      role: "heading",
      state: (state) => ({ text: state.title }),
      attrs: () => ({ "aria-level": "3", "data-change-review-part": "title" }),
    }),
    counts: slot<BaseSlotProps, ChangeReviewState["counts"]>({
      selects: outside,
      present: (state) => state.counts.name !== "",
      state: (state) => state.counts,
      attrs: () => ({ "data-change-review-part": "counts" }),
    }),
    trigger: slot<BaseSlotProps, Text>({
      selects: outside,
      present: (state) => !state.summaryOnly,
      role: "button",
      focus: "native",
      press: ({ api }, event) => api.toggle(event),
      state: () => ({ text: "Review" }),
      attrs: (state, { id }) => ({
        type: "button",
        "aria-expanded": state.expanded ? "true" : "false",
        "aria-controls": state.expanded ? `${id}-body` : undefined,
        "data-kind-button": "secondary",
        "data-kind-size": "sm",
        "data-change-review-part": "trigger",
      }),
    }),
    body: slot({
      selects: selects<ChangeReviewState, ChangeReviewApi, BaseSlotProps>({
        folders: [],
        closed: [],
        current: [],
      }),
      present: (state) => !state.summaryOnly && (!state.collapsible || state.expanded),
      attrs: (_, { id }) => ({ id: `${id}-body`, "data-change-review-part": "body" }),
      on: { keydown: (event, { api }) => api.escape(event as KeyboardEvent) },
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    list: slot<BaseSlotProps, ChangeReviewListState>({
      selects: selects<ChangeReviewState, ChangeReviewApi, BaseSlotProps>({ closed: [] }),
      state: (state, { api }) => api.listState(state),
      attrs: () => ({ "data-change-review-part": "list" }),
    }),
    diff: slot<BaseSlotProps, ChangeReviewDiffState>({
      selects: selects<ChangeReviewState, ChangeReviewApi, BaseSlotProps>({ folders: [] }),
      state: (state, { api }) => api.diffState(state),
      attrs: () => ({ "data-change-review-part": "diff" }),
    }),
    file: slot<FileProps & BaseSlotProps>({
      props: { value: "string" },
      selects: selects<ChangeReviewState, ChangeReviewApi, FileProps & BaseSlotProps>({
        folders: [],
        closed: [],
        entries: [],
        paths: [],
      }),
      attrs: (_, { key }) => ({ "data-change-review-part": "file", "data-path": key }),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
  }),
  // Files are listed by path, so an agent can name one to `select`.
  agent: {
    actions: ["select", "next", "previous", "expand", "collapse"],
    items: (api: ChangeReviewApi) => api.getPaths().map((path) => ({ value: path, label: path })),
    closed: true,
  },
});
