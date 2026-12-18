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
import type { DiffActionDetails, DiffOpenReason, DiffTarget } from "../diff/diff.js";
import { diffRows } from "../diff/rows.js";
import type { FileTreeExpandedChangeReason, FileTreeValueChangeReason } from "../file-tree/file-tree.js";
import { cached, memo } from "../memo.js";
import type { MotionMode } from "../motion/index.js";
import { parentFolders, pathItems, treeValues } from "../tree.js";

/**
 * `"item-press"`: a press, or Enter, on a file in the list. `"shortcut"`: `]` or `[`. `"imperative"`: an `api` call,
 * like an agent's.
 */
export type ChangeReviewSelectedChangeReason = "item-press" | "shortcut" | "imperative";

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
  /** Offers Keep on each file and change, and Keep all, as Diff's `onKeep` does. */
  onKeep?: (target: DiffTarget, details: DiffActionDetails) => unknown;
  /** Offers Undo, as Diff's `onUndo` does. Undo all asks first, in place. */
  onUndo?: (target: DiffTarget, details: DiffActionDetails) => unknown;
  /**
   * Whether each change of a file with several has its own Keep and Undo.
   * @default true
   */
  perChange?: boolean;
  /** Resolves colored tokens for each side of the selected file, as Diff's does. */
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
  expanded: string[];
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
  onKeep: ((target: DiffTarget, details: DiffActionDetails) => unknown) | undefined;
  onUndo: ((target: DiffTarget, details: DiffActionDetails) => unknown) | undefined;
  perChange: boolean;
  highlight: Highlight | undefined;
  keepLabel: string | undefined;
  undoLabel: string | undefined;
  agentConfirm: boolean;
  motion: MotionMode;
};

export type ChangeReviewApi = {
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
  /** `]` selects the next file and `[` the previous one. Called by the root. */
  keydown: (event: KeyboardEvent) => void;
  listState: (state: ChangeReviewState) => ChangeReviewListState;
  diffState: (state: ChangeReviewState) => ChangeReviewDiffState;
  recovery: ReturnType<typeof createFocusRecovery>;
};

type FileProps = { value: string };

type Slot<
  Props extends object = BaseSlotProps,
  Public extends object = Record<never, never>,
> = SlotDefinition<ChangeReviewState, ChangeReviewApi, Props, Public>;

type ChangeReviewSlots = {
  root: Slot;
  list: Slot<BaseSlotProps, ChangeReviewListState>;
  diff: Slot<BaseSlotProps, ChangeReviewDiffState>;
  file: Slot<FileProps & BaseSlotProps>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ChangeReviewPrimitive = ReturnType<
  typeof definePrimitive<ChangeReviewOptions, ChangeReviewState, ChangeReviewApi, ChangeReviewSlots>
>;

const noFiles: DiffFile[] = [];

const entryOf = (file: DiffFile): FileTreeEntry => {
  const rows = diffRows(file);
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

const presentation = (options: ChangeReviewOptions) => {
  const files = options.files ?? noFiles;
  const entries = listOf(files);
  return {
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
    onKeep: "action",
    onUndo: "action",
    perChange: "boolean",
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
      expanded: foldersOf(shown.paths),
      closed: [],
    };
  },
  sync: (options) => {
    const shown = presentation(options);
    return options.selected === undefined ? shown : { ...shown, selected: options.selected };
  },
  controlled: ["selected"],
  api: (context) => {
    const { store } = context;
    const change = createChange(context);
    const seen = new Set(store.get().expanded);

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
      const kept = state.expanded.filter((folder) => folders.has(folder));
      const opened = [...new Set([...arrived, ...reveal])].filter((folder) => !kept.includes(folder));
      const expanded =
        opened.length > 0 || kept.length < state.expanded.length ? [...kept, ...opened] : undefined;
      if (current === state.current && !expanded) return;
      store.set({ current, ...(expanded && { expanded }) });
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
    const several = () => store.get().paths.length > 1;

    // A folder's press only opens or closes it, and a refused file keeps the shown one: both cancel the File Tree's
    // change, which writes its selection back.
    const onValueChange: ChangeReviewListState["onValueChange"] = (value, details) => {
      if (value === null || !select(value, "item-press", details.event)) details.cancel();
    };
    const onExpandedChange: ChangeReviewListState["onExpandedChange"] = (expanded) => store.set({ expanded });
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
        highlight,
        keepLabel,
        undoLabel,
        agentConfirm,
        motion,
      }),
    );

    return {
      getSelected: () => store.get().current,
      getPaths: () => store.get().paths,
      select: (path) => select(path, "imperative"),
      get next() {
        return several() ? () => step(1) : undefined;
      },
      get previous() {
        return several() ? () => step(-1) : undefined;
      },
      keydown: (event) => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
        if ((event.key !== "]" && event.key !== "[") || !several()) return;
        event.preventDefault();
        step(event.key === "]" ? 1 : -1, event);
      },
      listState: (state) => listState(state.entries, state.current, state.expanded, state.motion),
      diffState: (state) =>
        diffState(
          state.current,
          state.files,
          openOf(state.paths, state.closed),
          state.canKeep,
          state.canUndo,
          state.perChange,
          state.highlight,
          state.keepLabel,
          state.undoLabel,
          state.agentConfirm,
          state.motion,
        ),
      // `]` or `[` inside the Diff replaces the file holding focus, so focus moves to the new file's row.
      recovery: createFocusRecovery({
        fallback: () => {
          const { current } = store.get();
          const file = current === null ? null : context.element("file", current);
          return file?.querySelector<HTMLElement>('[data-slot$="diff-file-trigger"]') ?? undefined;
        },
      }),
    };
  },
  slots: (slot) => ({
    root: slot({
      selects: selects<ChangeReviewState, ChangeReviewApi, BaseSlotProps>({ expanded: [], closed: [] }),
      role: "region",
      attrs: (state) => ({
        "aria-label": state.label,
        "aria-keyshortcuts": state.paths.length > 1 ? "] [" : undefined,
        "data-change-review-part": "root",
        "data-motion": state.motion,
      }),
      on: { keydown: (event, { api }) => api.keydown(event as KeyboardEvent) },
    }),
    list: slot<BaseSlotProps, ChangeReviewListState>({
      selects: selects<ChangeReviewState, ChangeReviewApi, BaseSlotProps>({ closed: [] }),
      state: (state, { api }) => api.listState(state),
      attrs: () => ({ "data-change-review-part": "list" }),
    }),
    diff: slot<BaseSlotProps, ChangeReviewDiffState>({
      selects: selects<ChangeReviewState, ChangeReviewApi, BaseSlotProps>({ expanded: [] }),
      state: (state, { api }) => api.diffState(state),
      attrs: () => ({ "data-change-review-part": "diff" }),
    }),
    file: slot<FileProps & BaseSlotProps>({
      props: { value: "string" },
      selects: selects<ChangeReviewState, ChangeReviewApi, FileProps & BaseSlotProps>({
        expanded: [],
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
    actions: ["select", "next", "previous"],
    items: (api: ChangeReviewApi) => api.getPaths().map((path) => ({ value: path, label: path })),
    closed: true,
  },
});
