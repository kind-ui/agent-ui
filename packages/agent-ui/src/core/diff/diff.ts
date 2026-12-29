import {
  type ActionDetails,
  announce,
  bindFindable,
  type ChangeDetails,
  createChange,
  createController,
  createFocusRecovery,
  createStickToBottom,
  createVirtualizer,
  css,
  hiddenAttrs,
  type SlotDefinition,
  selects,
  type VirtualItem,
  type Virtualizer,
} from "@ui-sdk/core";
import { createInputController } from "@ui-sdk/core/input";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { createTwoFilesPatch, formatPatch } from "diff";
import type { DiffFile, DiffThread } from "../../types/index.js";
import { actionSource } from "../action-source.js";
import { createCopy } from "../clipboard.js";
import type { Highlight, Token } from "../code-block/code-block.js";
import { definePrimitive } from "../define-primitive.js";
import { createListFocus, type ListFocus } from "../list-focus.js";
import { type LabelOptions, type Translate, translatorFor } from "../messages.js";
import type { MotionMode } from "../motion/index.js";
import { type ScrollViewportProps, scrollTabIndex, scrollViewportProps } from "../scroll-viewport.js";
import { bindStepPanel } from "../step/base.js";
import { plainText } from "../words.js";
import type {
  Comments,
  DiffCommentDetails,
  DiffCommentDraft,
  DiffCommentEdit,
  DiffCommentTarget,
  DiffCommentView,
  DiffComposerInputState,
  DiffComposerView,
  DiffResolveTarget,
  DiffThreadView,
} from "./comments.js";
import { DIFF_MESSAGES, type DiffMessages } from "./messages.js";
import { type DiffRow, type DiffRows, fileRows, LONG_LINE, tokenLines, unfolded } from "./rows.js";
import {
  type DiffLineView,
  type DiffTableRow,
  type DiffView,
  diffView,
  entryLines,
  entryText,
  type FileTable,
  fileTable,
  holdsRow,
  type TableEntry,
} from "./table.js";
import {
  changeDecision,
  type DiffAction,
  type DiffChangeView,
  type DiffFileView,
  type DiffSummaryView,
  diffAnnouncement,
  diffContents,
  diffError,
  fileDecision,
  keepSame,
  ownValue,
  targetKey,
} from "./view.js";

/** What Keep or Undo acts on: a file, one of its changes, or with no path every undecided file. */
export type DiffTarget = {
  path?: string;
  change?: number;
  /** The file's `id`, when it has one. */
  id?: string;
};

/** What kept or undid: a button, K or U on a focused row or change, or a call to the api or an agent. */
export type DiffActionDetails = ActionDetails & {
  reason: "keep-press" | "undo-press" | "shortcut" | "imperative";
};

/** What opened or closed a file. */
export type DiffOpenReason = "trigger-press" | "find-in-page" | "imperative";

/** What changed the view. */
export type DiffViewReason = "view-press" | "imperative";

export type DiffOptions = LabelOptions<DiffMessages> & {
  /** A handle for writing or submitting a draft from a host-owned comment editor. */
  controller?: DiffController;
  /** One file, or a run's changes. With several, a summary with Keep all and Undo all sits above them. */
  files?: DiffFile[];
  /**
   * The element that scrolls the Diff, like a review page's own scroller. A long file then draws the rows in that
   * element's view and grows to its full height, rather than scrolling in a box of its own. Set it once, as the Diff
   * mounts.
   */
  scroller?: HTMLElement | undefined;
  /**
   * Names the region.
   * @default "Changes", or the path of a one-file Diff
   */
  label?: string;
  /**
   * Offers Keep on each undecided file and change, and Keep all. Return a promise to show "Keeping…" until it
   * settles; the target stays locked until you report its `decision` or replace the file.
   */
  onKeep?: ((target: DiffTarget, details: DiffActionDetails) => unknown) | undefined;
  /** Offers Undo, as `onKeep` offers Keep. Undo all asks first, in place. */
  onUndo?: ((target: DiffTarget, details: DiffActionDetails) => unknown) | undefined;
  /**
   * Whether each change of a file with several has its own Keep and Undo. Turn it off when you can only apply whole
   * files.
   * @default true
   */
  perChange?: boolean;
  /** The paths of the open files. */
  open?: string[];
  /** @default the only file's path, else none */
  defaultOpen?: string[];
  onOpenChange?: (open: string[], details: ChangeDetails<DiffOpenReason>) => void;
  /** Requests an unloaded file when it opens. Replace it in `files` with its changes. Reject to show a retry message. */
  onLoadFile?: ((path: string) => unknown) | undefined;
  /** Side by side or unified, wrapped or not, and whether spacing counts. Save it to keep a person's choice. */
  view?: DiffView;
  /** @default { layout: "unified", wrap: false, ignoreWhitespace: false } */
  defaultView?: DiffView;
  onViewChange?: (view: Required<DiffView>, details: ChangeDetails<DiffViewReason>) => void;
  /**
   * Resolves colored tokens for a file's lines, as Code Block's does; they show plain until it does. It's called
   * for the lines in view, up to 600 at a time.
   */
  highlight?: Highlight | undefined;
  /** @default "Keep" */
  keepLabel?: string | undefined;
  /** @default "Undo" */
  undoLabel?: string | undefined;
  /**
   * Whether an agent needs a person to confirm its actions while Undo is offered. UI SDK marks the whole
   * component, so `keep`, `open` and `copy` need one then too.
   * @default true
   */
  agentConfirm?: boolean;
  /**
   * How much the open motion and a decided change's dimming animate. `"auto"` follows `prefers-reduced-motion`.
   * @default "auto"
   */
  motion?: MotionMode;
  /**
   * Review comments, each under the line it's on. A thread whose line isn't in the diff shows first in its file, as
   * outdated, and one on a folded line shows the lines around it. File-level threads appear above the patch.
   */
  threads?: DiffThread[];
  /**
   * Offers Comment in the file header and on each line, and Reply in each thread. Add the comment to `threads`.
   * A rejected promise keeps the composer open with its draft.
   */
  onComment?: ((comment: DiffCommentDraft, details: DiffCommentDetails) => unknown) | undefined;
  /** Offers Resolve and Reopen on each thread. It stays locked until you change the thread's `resolved`. */
  onResolve?: ((target: DiffResolveTarget, details: DiffCommentDetails) => unknown) | undefined;
  /** Saves an edited body for a comment with `canEdit`. Update `threads` with the result. */
  onEditComment?: ((edit: DiffCommentEdit, details: DiffCommentDetails) => unknown) | undefined;
  /** Deletes a comment with `canDelete`. Remove it from `threads` on success. */
  onDeleteComment?: ((target: DiffCommentTarget, details: DiffCommentDetails) => unknown) | undefined;
};

export type DiffState = {
  /** Reads the words for loading files and comment actions, from `labels`, `messages` and the English defaults. */
  t: Translate<DiffMessages>;
  /** The region's name. */
  label: string;
  /** Whether there's one file, whose row is the header, and no summary. */
  single: boolean;
  /** The files' paths, in order. */
  paths: readonly string[];
  files: Readonly<Record<string, DiffFileView>>;
  changes: Readonly<Record<string, DiffChangeView>>;
  /** The lines in the page, by key. */
  lines: Readonly<Record<string, DiffLineView>>;
  /** Each file's rows in the page: all of them, or those in view once it's long. */
  tables: Readonly<Record<string, readonly DiffTableRow[]>>;
  /** Files long enough to draw only the rows in view. */
  windows: Readonly<Record<string, DiffWindow>>;
  /** Where the rows of those files sit. */
  places: Readonly<Record<string, DiffPlace>>;
  summary: DiffSummaryView;
  /** Whether any file's patch is still arriving: no file can be kept or undone yet. */
  streaming: boolean;
  open: readonly string[];
  /** Files still closing, shown until their exit ends. */
  closing: readonly string[];
  view: Required<DiffView>;
  /** Whether there's room for the split layout. */
  wide: boolean;
  /** Whether `scroller` scrolls the files, so their boxes don't. */
  outerScroll: boolean;
  canKeep: boolean;
  canUndo: boolean;
  keepLabel: string;
  undoLabel: string;
  /** Whether Undo all is asking to be confirmed. */
  confirming: boolean;
  /** What Keep all or Undo all is sending, until every file it locked is decided. */
  allWorking: DiffAction | null;
  /** "Couldn't undo all changes" after Keep all or Undo all failed. */
  allError: string;
  /** Whether any call is pending. Agents wait on it. */
  pending: boolean;
  /** The file row with the Tab stop. */
  focused: string | null;
  agentConfirm: boolean;
  motion: MotionMode;
  /** True for 2 s after a file's patch is copied. */
  copied: boolean;
  /** Whether the comment buttons and Reply show: `onComment` is set and comments have loaded. */
  canComment: boolean;
  /** Whether Resolve and Reopen show: `onResolve` is set and comments have loaded. */
  canResolve: boolean;
  /** The threads, by key. Empty until comments load, a moment after `threads` or `onComment` is first set. */
  threads: Readonly<Record<string, DiffThreadView>>;
  /** Their comments, by key. */
  comments: Readonly<Record<string, DiffCommentView>>;
  /** The open composer: one at a time. */
  composer: DiffComposerView | null;
  /** The line whose comment button has the Tab stop. */
  focusedLine: string | null;
};

/** A long file's rows together. */
export type DiffWindow = {
  /** In pixels. */
  height: number;
  rows: number;
  /** The longest line's characters. */
  columns: number;
};

export type DiffPlace = {
  /** Pixels from the first row. */
  start: number;
  index: number;
  /** Whether find in page matched it last. */
  found: boolean;
};

export type DiffController = Pick<
  DiffApi,
  "writeComment" | "submitComment" | "reveal" | "startComment" | "pressFileComment"
>;

/** Creates a handle for the Diff's `controller` option. */
export const createDiffController = (): DiffController => createController<DiffController>();

export type DiffApi = {
  /** Writes into the open comment draft. */
  writeComment: (body: string) => void;
  /** Submits the open comment draft. */
  submitComment: () => void;
  /** Opens a file's comment composer, as its Comment button does, opening the file first. */
  pressFileComment: (path: string, event?: Event) => void;
  /**
   * Opens a file, by its path or `id`, shows the folded lines around `line` and scrolls it into view, or the file's
   * row without a line. Returns whether the file is in the diff and open.
   */
  reveal: (path: string, line?: number, side?: "old" | "new") => boolean;
  /**
   * Opens the comment composer on a line, by the file's path or `id`, opening the file and showing its folded lines
   * first; without a line, on the file. Returns whether it could: `onComment` is set and the line is in the diff.
   */
  startComment: (path: string, line?: number, side?: "old" | "new") => boolean;
  /** Keeps a file, a change, or with no path every undecided file. Offered while `onKeep` is set and nothing streams. */
  readonly keep: ((path?: string, change?: number, event?: Event) => void) | undefined;
  /** Undoes a file, a change, or with no path every undecided file, without asking. Offered as `keep` is. */
  readonly undo: ((path?: string, change?: number, event?: Event) => void) | undefined;
  /** Opens a file. Offered while one is closed. */
  readonly open: ((path: string) => boolean) | undefined;
  /** Shows every collapsed run of unchanged lines. Offered while there's one. */
  readonly expandAll: (() => void) | undefined;
  /** Copies a file's patch, and resolves with whether the clipboard write went through. */
  readonly copy: ((path: string) => Promise<boolean>) | undefined;
  setOpen: (
    path: string,
    open: boolean,
    cause?: { reason?: DiffOpenReason; event?: Event | undefined },
  ) => boolean;
  /** Shows a collapsed run, by its line's key. */
  expand: (key: string) => void;
  getView: () => Required<DiffView>;
  /** Changes how the lines show, keeping what `view` leaves out. */
  setView: (view: DiffView, event?: Event) => boolean;
  /** Asks to confirm Undo all, or stops asking. */
  setConfirming: (confirming: boolean) => void;
  list: ListFocus<DiffState, FileProps>;
  recovery: ReturnType<typeof createFocusRecovery>;
  /** From a run's button to its file's lines, once they show. */
  runRecovery: ReturnType<typeof createFocusRecovery>;
  /** From a view toggle that leaves to one that stays. */
  toggleRecovery: ReturnType<typeof createFocusRecovery>;
  bindContent: (el: HTMLElement, path: string) => () => void;
  bindRoot: (el: HTMLElement) => () => void;
  bindViewport: (el: HTMLElement, path: string) => () => void;
  /** Measures a long file's row. */
  bindRow: (el: HTMLElement, key: string) => () => void;
  /** Keeps the row with focus in the page while the rest scroll away. */
  holdRow: (key: string | undefined) => void;
  /** A file's column headers in the layout it shows. */
  columns: (path: string) => readonly DiffColumn[];
  /** The files' paths, for the agent's items. */
  getPaths: () => readonly string[];
  /** Whether `node` sits in a file's lines, where a change's header takes K and U. */
  inContent: (path: string, node: Node) => boolean;
  /** K keeps and U undoes the file or change a focused row holds. */
  shortcut: (event: KeyboardEvent, path: string, change?: number) => void;
  /**
   * Comments on lines of a file, settling as `onComment`'s promise does; a file not in the diff rejects. Offered
   * while `onComment` is set.
   */
  readonly comment:
    | ((path: string, side: "old" | "new", line: number, body: string, startLine?: number) => Promise<void>)
    | undefined;
  /** Replies in a thread, by its id, settling as `onComment`'s promise does. Offered while `onComment` is set and there's a thread. */
  readonly reply: ((threadId: string, body: string) => Promise<void>) | undefined;
  /** Resolves a thread, by its id. Offered while `onResolve` is set and a thread isn't resolved. */
  readonly resolve: ((threadId: string) => Promise<void> | undefined) | undefined;
  /** Reopens a resolved thread, by its id. Offered while `onResolve` is set and a thread is resolved. */
  readonly reopen: ((threadId: string) => Promise<void> | undefined) | undefined;
  /** What the comment parts call, once comments load. */
  readonly comments: Comments | undefined;
};

type FileProps = { value?: string };
type FromFile = FileProps & BaseSlotProps;

type DiffSlot<
  Props extends object = BaseSlotProps,
  Public extends object = Record<never, never>,
> = SlotDefinition<DiffState, DiffApi, Props, Public>;

type Text = { text: string };
/** "+4" and "−2", each empty when zero, and "4 additions, 2 deletions" for screen readers. */
type Counts = { added: string; removed: string; name: string };

type DiffSlots = {
  root: DiffSlot;
  summary: DiffSlot;
  "summary-title": DiffSlot<BaseSlotProps, Text>;
  "summary-counts": DiffSlot<BaseSlotProps, Counts>;
  "summary-mark": DiffSlot;
  "summary-progress": DiffSlot<BaseSlotProps, Text>;
  "summary-outcome": DiffSlot<BaseSlotProps, Text>;
  "summary-actions": DiffSlot;
  "undo-all": DiffSlot<BaseSlotProps, Text>;
  "keep-all": DiffSlot<BaseSlotProps, Text>;
  "undo-all-question": DiffSlot<BaseSlotProps, { text: string; warning: string }>;
  "undo-all-cancel": DiffSlot<BaseSlotProps, Text>;
  "undo-all-confirm": DiffSlot<BaseSlotProps, Text>;
  "summary-error": DiffSlot<BaseSlotProps, Text>;
  tools: DiffSlot;
  "split-toggle": DiffSlot;
  "wrap-toggle": DiffSlot;
  "whitespace-toggle": DiffSlot;
  list: DiffSlot<BaseSlotProps, { paths: readonly string[] }>;
  file: DiffSlot<FromFile, { file: DiffFileView | undefined; single: boolean; canComment: boolean }>;
  "file-trigger": DiffSlot<FromFile>;
  "file-header-actions": DiffSlot<FromFile, { path: string }>;
  "file-comment": DiffSlot<FromFile, Text>;
  "file-path": DiffSlot<FromFile, Text>;
  "file-old-path": DiffSlot<FromFile, Text>;
  "file-status": DiffSlot<FromFile, Text>;
  "file-counts": DiffSlot<FromFile, Counts>;
  "file-mark": DiffSlot<FromFile>;
  "file-actions": DiffSlot<FromFile>;
  "file-undo": DiffSlot<FromFile, Text>;
  "file-keep": DiffSlot<FromFile, Text>;
  "file-outcome": DiffSlot<FromFile, { text: string; working: boolean }>;
  "file-error": DiffSlot<FromFile, Text>;
  "file-content": DiffSlot<FromFile>;
  "file-note": DiffSlot<FromFile, Text>;
  viewport: DiffSlot<FromFile & ScrollViewportProps>;
  table: DiffSlot<FromFile, { rows: readonly DiffTableRow[]; columns: readonly DiffColumn[] }>;
  head: DiffSlot<FromFile>;
  column: DiffSlot<{ value?: string } & BaseSlotProps, Text>;
  change: DiffSlot<FromLine>;
  "change-title": DiffSlot<FromLine, Text>;
  "change-undo": DiffSlot<FromLine, Text>;
  "change-keep": DiffSlot<FromLine, Text>;
  "change-outcome": DiffSlot<FromLine, { text: string; working: boolean }>;
  "change-error": DiffSlot<FromLine, Text>;
  pair: DiffSlot<FromLine, { old: string; new: string }>;
  line: DiffSlot<FromLine, { kind: DiffLineView["kind"]; side: DiffLineView["side"] }>;
  "old-number": DiffSlot<FromLine, Text>;
  "new-number": DiffSlot<FromLine, Text>;
  sign: DiffSlot<FromLine, Text>;
  code: DiffSlot<FromLine, { line: DiffLineView | undefined }>;
  collapsed: DiffSlot<FromLine, Text>;
  "collapsed-text": DiffSlot<FromLine, Text>;
  "line-comment": DiffSlot<FromLine>;
  thread: DiffSlot<FromLine>;
  "thread-cell": DiffSlot<FromLine, { thread: DiffThreadView | undefined }>;
  "thread-toggle": DiffSlot<FromLine, { title: string; status: string; count: string }>;
  "thread-comments": DiffSlot<FromLine, { comments: readonly string[] }>;
  comment: DiffSlot<FromLine, DiffCommentView>;
  "comment-edit": DiffSlot<FromLine, Text>;
  "comment-delete": DiffSlot<FromLine, Text>;
  "thread-reply": DiffSlot<FromLine, Text>;
  "thread-resolve": DiffSlot<FromLine, Text>;
  composer: DiffSlot<FromLine>;
  "composer-cell": DiffSlot<
    FromLine,
    { composer: DiffComposerView | null; input: DiffComposerInputState | undefined }
  >;
  "composer-cancel": DiffSlot<FromLine, Text>;
  "composer-submit": DiffSlot<FromLine, Text>;
};

type FromLine = { value?: string } & BaseSlotProps;

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type DiffPrimitive = ReturnType<typeof definePrimitive<DiffOptions, DiffState, DiffApi, DiffSlots>>;

const COLUMNS: Partial<Record<string, keyof DiffMessages>> = {
  old: "oldLine",
  new: "newLine",
  sign: "change",
  code: "code",
  "old-code": "oldCode",
  "new-code": "newCode",
};
const LAYOUT_COLUMNS = {
  unified: ["old", "new", "sign", "code"],
  split: ["old", "old-code", "new", "new-code"],
};

export type DiffColumn = { key: string; name: string };

const SIGNS: Partial<Record<DiffLineView["kind"], string>> = { add: "+", remove: "\u2212" };

/** A file longer than this draws only the rows in view, or than `SHARED_LIMIT` once the files together are long. */
const WINDOW_LIMIT = 400;
const SHARED_LIMIT = 60;
/** Past this many rows in every file together, closed files draw none and long ones share `SHARED_LIMIT`. */
const TOTAL_LIMIT = 2000;
/** Find in page sees the rows that aren't drawn up to this many: past it, its stand-ins slow scrolling down. */
const FINDABLE_LIMIT = 5000;
/** Rows drawn until the viewport is measured, enough to fill it. */
const FIRST_ROWS = 40;
const ROW_HEIGHTS = { line: 20, change: 38, run: 28 };
const OVERSCAN = 8;
const SPLIT_WIDTH = 640;
/** Lines the highlighter gets at once, and those before them that give it context. */
const CHUNK = 500;
const LEAD = 100;

const layoutOf = (state: DiffState) => (state.wide ? state.view.layout : "unified");

const heightOf = (entry: TableEntry | undefined) =>
  entry?.size ??
  (entry?.kind === "change" ? ROW_HEIGHTS.change : entry?.row?.lines ? ROW_HEIGHTS.run : ROW_HEIGHTS.line);

const firstItems = (entries: readonly TableEntry[]): VirtualItem[] => {
  let start = 0;
  return entries.slice(0, FIRST_ROWS).map((entry, index) => {
    const size = heightOf(entry);
    const item = { index, key: entry.key, start, size };
    start += size;
    return item;
  });
};

const rowCount = ({ hunks, end }: DiffRows) =>
  hunks.reduce((count, hunk) => count + hunk.gap.length + hunk.rows.length + 1, end.length);

const flags = (options: DiffOptions, t = translatorFor(DIFF_MESSAGES, options)) => ({
  t,
  canKeep: options.onKeep !== undefined,
  canUndo: options.onUndo !== undefined,
  keepLabel: options.keepLabel ?? t("keep"),
  undoLabel: options.undoLabel ?? t("undo"),
  agentConfirm: options.agentConfirm ?? true,
  motion: options.motion ?? "auto",
  outerScroll: options.scroller !== undefined,
});

/** Whether a patch only grew, so what it held before reads as it did. */
const continues = (before: DiffRows, after: DiffRows) =>
  before === after ||
  (before.input.patch !== undefined && after.input.patch?.startsWith(before.input.patch) === true);

const uniquePaths = (files: readonly DiffFile[]) => [...new Set(files.map((file) => file.path))];

const labelOf = (options: DiffOptions, paths: readonly string[], t: Translate<DiffMessages>) =>
  options.label ?? (paths.length === 1 ? (paths[0] as string) : t("changes"));

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((value, i) => value === b[i]);

const fromFile = { value: { kind: "string", from: "file" } } as const;
const fromLine = { value: { kind: "string", from: "line" } } as const;
const fromChange = { value: { kind: "string", from: "change" } } as const;
const fromThread = { value: { kind: "string", from: "thread" } } as const;
const fromComposer = { value: { kind: "string", from: "composer" } } as const;

// Each part hears only its own entry: a streamed line reaches the rows it changed and its file's table.
const own = <Props extends { value?: string }>(
  record:
    | "files"
    | "lines"
    | "changes"
    | "tables"
    | "places"
    | "threads"
    | "comments"
    | "composer"
    | "viewport",
) =>
  selects<DiffState, DiffApi, Props>({
    paths: [],
    files: record === "files" || record === "viewport" ? ({ key }) => [key] : [],
    ...(record !== "files" && { canComment: [] }),
    lines: record === "lines" ? ({ key }) => [key] : [],
    changes: record === "changes" ? ({ key }) => [key] : [],
    tables: record === "tables" || record === "viewport" ? ({ key }) => [key] : [],
    windows: record === "tables" ? ({ key }) => [key] : [],
    places:
      record === "places" || record === "lines" || record === "changes" || record === "composer"
        ? ({ key }) => [key]
        : [],
    summary: [],
    open: record === "files" ? ({ key }) => [key] : [],
    closing: record === "files" ? ({ key }) => [key] : [],
    threads: record === "threads" ? ({ key }) => [key] : [],
    comments: record === "comments" ? ({ key }) => [key] : [],
    // A thread's Reply leaves while the composer replies in it, and the composer's parts read only it.
    ...(record !== "threads" && record !== "composer" && { composer: [] }),
    focusedLine: record === "lines" ? ({ key }) => [key, null] : [],
  });

const ownFile = own<FromFile>("files");
const ownLine = own<FromLine>("lines");
const ownChange = own<FromLine>("changes");
const ownThread = own<FromLine>("threads");
const ofComposer = own<FromLine>("composer");

// The summary reads no file, line or change.
const unread = {
  lines: [],
  changes: [],
  tables: [],
  windows: [],
  places: [],
  open: [],
  closing: [],
  focused: [],
  threads: [],
  comments: [],
  composer: [],
  focusedLine: [],
} as const;
const outside = selects<DiffState, DiffApi, BaseSlotProps>({ ...unread, files: [] });
// The view's toggles don't read the summary either.
const unreadSummary = { summary: [], confirming: [], allWorking: [], allError: [], pending: [] } as const;
const ofView = selects<DiffState, DiffApi, BaseSlotProps>({ ...unread, ...unreadSummary, files: [] });

const lineKey = (key: string) => key.slice(0, key.lastIndexOf("#"));
const NO_RUNS: ReadonlySet<string> = new Set();

const buttonAttrs = (variant: string, disabled = false) => ({
  type: "button",
  "data-kind-button": variant,
  "data-kind-size": "sm",
  "aria-disabled": disabled ? "true" : undefined,
});

const toggleAttrs = (label: string, icon: string, pressed: boolean) => ({
  type: "button",
  "data-kind-icon-button": "",
  "data-kind-size": "sm",
  "data-diff-tool": icon,
  "aria-label": label,
  "aria-pressed": pressed ? "true" : "false",
});

/** A drawn row's place in a long file, for its styles and its position among the rows that aren't drawn. */
const placeAttrs = (state: DiffState, key: string) => {
  const place = state.places[key];
  return {
    // The column headers are the table's first row.
    "aria-rowindex": place && String(place.index + 2),
    "data-found": place?.found ? "" : undefined,
    style: place && css({ "--kind-diff-row-start": `${place.start}px` }),
  };
};

export const diffPrimitive: DiffPrimitive = definePrimitive<DiffOptions, DiffState, DiffApi, DiffSlots>({
  name: "kind-diff",
  options: {
    controller: "value",
    files: "value",
    scroller: "value",
    label: "string",
    onKeep: "action",
    onUndo: "action",
    perChange: "boolean",
    open: "list",
    defaultOpen: "list",
    onOpenChange: "callback",
    onLoadFile: "action",
    view: "value",
    defaultView: "value",
    onViewChange: "callback",
    highlight: "value",
    keepLabel: "string",
    undoLabel: "string",
    agentConfirm: "boolean",
    motion: "string",
    threads: "value",
    onComment: "action",
    onResolve: "action",
    onEditComment: "action",
    onDeleteComment: "action",
    messages: "value",
    labels: "value",
  },
  state: (options) => {
    const t = translatorFor(DIFF_MESSAGES, options);
    const files = options.files ?? [];
    const paths = uniquePaths(files);
    const view = diffView(options.view ?? options.defaultView ?? {});
    const parsed = new Map(
      files.filter((file) => file.loaded !== false).map((file) => [file.path, fileRows(file)]),
    );
    const contents = diffContents({
      t,
      files,
      parsed,
      ignoreWhitespace: view.ignoreWhitespace,
      working: {},
      errors: {},
      perChange: options.perChange ?? true,
      canKeep: options.onKeep !== undefined,
      canUndo: options.onUndo !== undefined,
      threads: options.threads ?? [],
    });
    return {
      ...flags(options, t),
      ...contents,
      lines: {},
      tables: {},
      windows: {},
      places: {},
      label: labelOf(options, paths, t),
      single: paths.length === 1,
      open: options.open ?? options.defaultOpen ?? (paths.length === 1 ? paths : []),
      closing: [],
      view,
      wide: true,
      confirming: false,
      allWorking: null,
      allError: "",
      pending: false,
      focused: null,
      copied: false,
      threads: {},
      comments: {},
      composer: null,
      focusedLine: null,
      canComment: false,
      canResolve: false,
    };
  },
  // The files reach state in `api`, which keeps the rows it parsed before.
  sync: (options) => ({
    ...flags(options),
    ...(options.open === undefined ? {} : { open: options.open }),
    ...(options.view === undefined ? {} : { view: diffView(options.view) }),
  }),
  controlled: ["open", "view"],
  api: (context) => {
    const { store } = context;
    const translate = () => translatorFor(DIFF_MESSAGES, context.options());
    const change = createChange(context);
    const copy = createCopy(context, "copied", (word) => translate()(word));
    let parsed = new Map<string, DiffRows>();
    const expanded = new Set<string>();
    // Moves on whenever a run opens, so a file's rows are laid out again.
    let expansions = 0;
    let working: Record<string, DiffAction> = {};
    let errors: Record<string, DiffAction> = {};
    let allError: DiffAction | undefined;
    let destroyed = false;
    // Each locked target, with the file it was locked for and the call that locked it.
    const locks = new Map<string, { action: DiffAction; file: DiffFile; call: number; all: boolean }>();
    const isPending = () => [...locks.values()].some((lock) => lock.call > 0) || comments?.pending() === true;
    let calls = 0;
    let comments: Comments | undefined;
    let loadingComments = false;
    const fileLoads = new Map<string, { state: "loading" | "requested" | "error" }>();
    let unloaded = new Set<string>();
    let loadQueued = false;
    let rootBound = false;
    let filesByPath = new Map<string, DiffFile>();
    let commentOnOpen: string | undefined;

    const fileOf = (path: string) => filesByPath.get(path);
    // A line `startComment` named, waiting for its file to open and comments to load.
    let lineOnOpen: { path: string; line: number; side: "old" | "new" } | undefined;
    function openFileComment() {
      if (comments && lineOnOpen && store.get().open.includes(lineOnOpen.path)) {
        const { path, line, side } = lineOnOpen;
        lineOnOpen = undefined;
        comments.pressAt(path, side, line);
      }
      if (!comments || !commentOnOpen || !store.get().open.includes(commentOnOpen)) return;
      const path = commentOnOpen;
      commentOnOpen = undefined;
      comments.pressFile(path);
    }

    const loadOpenFiles = () => {
      if (!rootBound || loadQueued || !unloaded.size || !context.options().onLoadFile) return;
      loadQueued = true;
      queueMicrotask(() => {
        loadQueued = false;
        if (destroyed || !rootBound) return;
        if (!context.options().onLoadFile) return;
        const requests: Array<[string, { state: "loading" | "requested" | "error" }]> = [];
        for (const path of store.get().open) {
          if (!unloaded.has(path) || fileLoads.has(path)) continue;
          const request = { state: "loading" } as const;
          fileLoads.set(path, request);
          requests.push([path, request]);
        }
        if (!requests.length) return;
        show(contents());
        for (const [path, request] of requests) {
          if (fileLoads.get(path) !== request) continue;
          const handler = context.options().onLoadFile;
          if (!handler || !rootBound || destroyed || !store.get().open.includes(path)) {
            fileLoads.delete(path);
            continue;
          }
          const settle = (state: "requested" | "error") => {
            if (destroyed || fileLoads.get(path) !== request) return;
            if (store.get().open.includes(path)) fileLoads.set(path, { state });
            else fileLoads.delete(path);
            show(contents());
            if (state === "error")
              announce(translatorFor(DIFF_MESSAGES, context.options())("loadFailedAnnouncement", { path }), {
                priority: "polite",
              });
          };
          new Promise((resolve) => resolve(handler(path))).then(
            () => settle("requested"),
            () => settle("error"),
          );
        }
      });
    };

    /** Everything in state but the rows. */
    const contents = (): Partial<DiffState> => {
      const options = context.options();
      const t = translate();
      const state = store.get();
      const next = diffContents({
        t,
        files: options.files ?? [],
        parsed,
        ignoreWhitespace: state.view.ignoreWhitespace,
        working,
        errors,
        perChange: options.perChange ?? true,
        canKeep: options.onKeep !== undefined,
        canUndo: options.onUndo !== undefined,
        threads: options.threads ?? [],
        loadStates: fileLoads,
      });
      const paths = sameList(state.paths, next.paths) ? state.paths : next.paths;
      return {
        paths,
        files: keepSame(state.files, next.files),
        changes: keepSame(state.changes, next.changes),
        summary: keepSame({ s: state.summary }, { s: next.summary }).s as DiffSummaryView,
        streaming: next.streaming,
        allError: diffError(allError, undefined, undefined, t),
        label: labelOf(options, paths, t),
        single: paths.length === 1,
        pending: isPending(),
        // Only once comments load, so no comment part shows before its code is in.
        canComment: comments !== undefined && options.onComment !== undefined,
        canResolve: comments !== undefined && options.onResolve !== undefined,
      };
    };

    const tables = new Map<
      string,
      { source: DiffRows; id: string; t: Translate<DiffMessages>; table: FileTable }
    >();
    const tableOf = (path: string): FileTable => {
      const { perChange = true } = context.options();
      const state = store.get();
      const source = parsed.get(path);
      if (!source) return { entries: [], columns: 0 };
      const needsHeaders = perChange && (state.canKeep || state.canUndo);
      const layout = layoutOf(state);
      const { ignoreWhitespace } = state.view;
      // Runs that hold a thread's line show it.
      const runs = comments?.runs(path, source) ?? NO_RUNS;
      const id = [layout, ignoreWhitespace, needsHeaders, expansions, ...runs].join(" ");
      const t = translate();
      const known = tables.get(path);
      if (known?.source === source && known.id === id && known.t === t) return known.table;
      const table = fileTable(path, source, {
        t,
        layout,
        ignoreWhitespace,
        isExpanded: (row) => expanded.has(`${path}#${row}`) || runs.has(row),
        perChange: needsHeaders,
      });
      tables.set(path, { source, id, t, table });
      return table;
    };
    /** A file's rows, with its threads and the composer among them once comments load. */
    const entriesOf = (path: string): readonly TableEntry[] => {
      const { entries } = tableOf(path);
      if (!comments) return entries;
      const file = fileOf(path);
      return comments.place(path, entries, file?.loaded !== false, file?.lineNumbers !== false);
    };

    const virtuals = new Map<string, Virtualizer>();
    // The entries in the page, by path.
    const drawn = new Map<string, readonly TableEntry[]>();
    // The rows each virtualizer last laid out.
    const laidOut = new Map<string, readonly TableEntry[]>();
    let held: string | undefined;

    type Row = { el: HTMLElement; index?: number; virtual?: Virtualizer; unmeasure?: () => void };
    const rowElements = new Map<string, Row>();
    // A row's index moves when a run above it opens, while its element stays.
    const measure = (key: string) => {
      const row = rowElements.get(key);
      const index = store.get().places[key]?.index;
      const virtual = index === undefined ? undefined : virtuals.get(lineKey(key));
      if (!row || (row.index === index && row.virtual === virtual)) return;
      row.unmeasure?.();
      if (index === undefined || !virtual) rowElements.set(key, { el: row.el });
      else rowElements.set(key, { el: row.el, index, virtual, unmeasure: virtual.measure(index, row.el) });
    };

    /** Puts the rows in view, and their lines, in state, with `more` in the same write. */
    const show = (more: Partial<DiffState> = {}) => {
      const t = translate();
      const state = store.get();
      const canComment = more.canComment ?? state.canComment;
      const files = context.options().files ?? [];
      const lines: Record<string, DiffLineView> = {};
      const rows: Record<string, readonly DiffTableRow[]> = {};
      const windows: Record<string, DiffWindow> = {};
      const places: Record<string, DiffPlace> = {};
      drawn.clear();
      let total = 0;
      for (const [path, source] of parsed) {
        total += tables.has(path) ? entriesOf(path).length : rowCount(source);
      }
      const limit = total > TOTAL_LIMIT ? SHARED_LIMIT : WINDOW_LIMIT;
      for (const file of files) {
        const { path } = file;
        if (file.loaded === false && (!comments || !state.open.includes(path))) continue;
        const shown = state.open.includes(path) || state.closing.includes(path);
        if (Object.hasOwn(rows, path) || (total > TOTAL_LIMIT && !shown)) continue;
        const { columns } = tableOf(path);
        const entries = entriesOf(path);
        let inView = entries;
        if (entries.length > limit) {
          const virtual = virtuals.get(path);
          const before = laidOut.get(path);
          laidOut.set(path, entries);
          // It lays out again by itself only when the count changes.
          if (before && before !== entries && before.length === entries.length) virtual?.refresh();
          const items = virtual?.items().length ? virtual.items() : firstItems(entries);
          inView = items.flatMap(({ index, start, found }) => {
            const entry = entries[index];
            if (entry) places[entry.key] = { start, index, found: found === true };
            return entry ?? [];
          });
          windows[path] = {
            height: virtual?.size() || entries.reduce((height, entry) => height + heightOf(entry), 0),
            rows: entries.length,
            columns,
          };
        }
        drawn.set(path, inView);
        rows[path] = inView.map(({ key, kind }) => ({ key, kind }));
        const range = comments?.selected(path, entries);
        const selected = new Set(range && entries.slice(range.start, range.end + 1).map(({ key }) => key));
        for (const entry of inView) {
          for (const [key, view] of entryLines(entry, {
            t,
            numbers: file.lineNumbers !== false,
            ignoreWhitespace: state.view.ignoreWhitespace,
            isUndone: (index) => changeDecision(file, parsed.get(path), index) === "undone",
            tokens: (row) => tokensOf(path, row),
          })) {
            const isSelected =
              selected.has(entry.key) && (view.side === undefined || view.side === range?.side);
            const comment = canComment && view.anchor !== undefined;
            lines[key] = isSelected || comment ? { ...view, selected: isSelected, comment } : view;
          }
        }
      }
      const views = comments?.views();
      store.set({
        ...more,
        pending: isPending(),
        ...(views && {
          threads: keepSame(state.threads, views.threads),
          comments: keepSame(state.comments, views.comments),
          composer: keepSame({ c: state.composer }, { c: views.composer }).c as DiffComposerView | null,
        }),
        lines: keepSame(state.lines, lines),
        tables: keepSame(state.tables, rows),
        windows: keepSame(state.windows, windows),
        places: keepSame(state.places, places),
      });
      for (const key in places) measure(key);
      highlight();
    };

    const update = () => {
      const { files = [], onLoadFile } = context.options();
      filesByPath = new Map(files.map((file) => [file.path, file]));
      const before = parsed;
      unloaded = new Set();
      parsed = new Map();
      for (const file of files) {
        if (file.loaded === false) unloaded.add(file.path);
        else parsed.set(file.path, fileRows(file, before.get(file.path)));
      }
      for (const path of fileLoads.keys()) {
        if (!onLoadFile || !unloaded.has(path)) fileLoads.delete(path);
      }
      if (commentOnOpen && !filesByPath.has(commentOnOpen)) commentOnOpen = undefined;
      if (lineOnOpen && !filesByPath.has(lineOnOpen.path)) lineOnOpen = undefined;
      for (const [path, rows] of before) {
        if (!parsed.has(path)) forget(path);
        else if (!continues(rows, parsed.get(path) as DiffRows)) outdate(path);
      }
      releaseSettled();
      comments?.update();
      if (!comments && !loadingComments) {
        const { threads, onComment } = context.options();
        if (threads?.length || onComment) loadComments();
      }
      show(contents());
      loadOpenFiles();
    };

    // Loaded on first use, so a Diff without comments carries none of their code.
    const loadComments = () => {
      loadingComments = true;
      void import("./comments.js").then(({ createComments }) => {
        if (destroyed) return;
        comments = createComments({
          translate,
          entries: entriesOf,
          show: () => show(),
          reveal: (path, index) => virtuals.get(path)?.scrollToIndex(index),
          destroyed: () => destroyed,
          announce,
          actionSource,
          plainText,
          createInputController,
          context,
          createListFocus,
          createFocusRecovery,
          t: () => translatorFor(DIFF_MESSAGES, context.options()),
        });
        comments.update();
        show(contents());
        openFileComment();
      });
    };

    /** Lays the rows out again, keeping each long file's top row where it is. */
    const relayout = () => {
      const { places } = store.get();
      // From what was drawn last, since the virtualizer already reads the new rows.
      const tops = [...virtuals].map(([path, virtual]) => {
        const rows = (drawn.get(path) ?? []).filter(({ key }) => key !== held);
        const first = rows[0] && places[rows[0].key];
        // The rows before the first one in view are the virtualizer's overscan. At the start there's nothing to keep.
        return { path, virtual, top: first?.index ? rows[OVERSCAN] : undefined };
      });
      // The virtualizer forgets their sizes, and rows that keep theirs don't report it again.
      for (const row of rowElements.values()) delete row.index;
      for (const { path, virtual, top } of tops) {
        const entries = entriesOf(path);
        virtual.reset();
        if (!top) continue;
        const key = (top.row ?? top.new ?? top.old)?.key;
        const index = entries.findIndex((entry) =>
          key === undefined ? entry.key === top.key : holdsRow(entry, key),
        );
        if (index < 0) continue;
        // The page still has the old table, and a scroll stops at its end.
        context.element("table", path)?.style.setProperty("--kind-diff-table-height", `${virtual.size()}px`);
        virtual.scrollToIndex(index, { align: "start" });
      }
      show(contents());
    };

    let seen = store.get();
    let shownView = seen.view;
    store.subscribe(() => {
      const state = store.get();
      const before = seen;
      seen = state;
      const view = diffView(state.view);
      const changed = view !== shownView || layoutOf(before) !== layoutOf(state);
      shownView = view;
      const opened = before.open !== state.open;
      let resetLoad = false;
      if (opened && fileLoads.size) {
        for (const [path, request] of fileLoads) {
          if (request.state !== "loading" && !state.open.includes(path)) {
            fileLoads.delete(path);
            resetLoad = true;
          }
        }
      }
      if (opened) loadOpenFiles();
      if (changed) relayout();
      else if (resetLoad) show(contents());
      else if (opened || before.closing !== state.closing) show();
      if (opened) openFileComment();
    });

    // A target stays locked until the host decides it or replaces its file (§4.1).
    const decided = (key: string, file: DiffFile | undefined) => {
      if (!file) return true;
      const hash = key.lastIndexOf("#");
      const isChange = hash > -1 && key.slice(0, hash) === file.path;
      if (isChange)
        return changeDecision(file, parsed.get(file.path), Number(key.slice(hash + 1))) !== undefined;
      return fileDecision(file, parsed.get(file.path)) !== undefined;
    };
    const sameContent = (a: DiffFile, b: DiffFile) =>
      a.loaded === b.loaded &&
      a.patch === b.patch &&
      a.before === b.before &&
      a.after === b.after &&
      a.hunks === b.hunks;

    const releaseSettled = () => {
      const done: { action: DiffAction; key: string; path: string; all: boolean }[] = [];
      for (const [key, lock] of locks) {
        const file = fileOf(lock.file.path);
        if (!decided(key, file) && file && sameContent(file, lock.file)) continue;
        locks.delete(key);
        delete working[key];
        if (decided(key, file)) done.push({ action: lock.action, key, path: lock.file.path, all: lock.all });
      }
      working = { ...working };
      const { allWorking } = store.get();
      const words = done
        .filter((each) => !each.all)
        .map((each) =>
          diffAnnouncement(
            each.action,
            each.path,
            each.key === each.path ? undefined : Number(each.key.slice(each.key.lastIndexOf("#") + 1)),
            0,
            translate(),
          ),
        );
      if (allWorking && ![...locks.values()].some((lock) => lock.all)) {
        const count = done.filter((each) => each.all).length;
        if (count > 0) words.push(diffAnnouncement(allWorking, undefined, undefined, count, translate()));
        store.set({ allWorking: null, confirming: false });
      }
      if (words.length > 0) announce(plainText(words.join(". ")), { priority: "polite" });
    };

    const run = (action: DiffAction, target: DiffTarget, event: Event | undefined, shortcut: boolean) => {
      const options = context.options();
      const handler = action === "keep" ? options.onKeep : options.onUndo;
      const state = store.get();
      if (!handler || state.streaming) return;
      const { path, change: index } = target;
      let keys: string[];
      if (path === undefined) {
        if (state.allWorking) return;
        keys = state.paths.filter((each) => {
          const view = state.files[each];
          return view && !view.decision && !view.working;
        });
        if (keys.length === 0) return;
      } else {
        const view = state.files[path];
        if (!view || view.decision || view.working) return;
        if (index !== undefined) {
          const changeView = state.changes[`${path}#h${index}`];
          if (!changeView?.actionable) return;
        }
        keys = [targetKey(path, index)];
      }
      const call = ++calls;
      for (const key of keys) {
        const lockedFile = fileOf(path ?? key) as DiffFile;
        locks.set(key, { action, file: lockedFile, call, all: path === undefined });
        working[key] = action;
        delete errors[key];
      }
      working = { ...working };
      errors = { ...errors };
      if (path === undefined) {
        allError = undefined;
        store.set({ allWorking: action, allError: "" });
      }
      store.set(contents());
      const reason: DiffActionDetails["reason"] = shortcut
        ? "shortcut"
        : event
          ? action === "keep"
            ? "keep-press"
            : "undo-press"
          : "imperative";
      const details: DiffActionDetails = { reason, source: actionSource(event, reason) };
      const settle = (failed: boolean) => {
        if (destroyed) return;
        let changed = false;
        for (const [key, lock] of locks) {
          if (lock.call !== call) continue;
          if (failed) {
            locks.delete(key);
            delete working[key];
            changed = true;
          } else lock.call = 0;
        }
        if (failed && changed) {
          working = { ...working };
          const message = diffError(action, path, index, translate());
          if (path === undefined) {
            allError = action;
            store.set({ allWorking: null, confirming: false });
          } else errors = { ...errors, [targetKey(path, index)]: action };
          announce(plainText(message), { priority: "polite" });
        }
        releaseSettled();
        store.set(contents());
      };
      const id = path === undefined ? undefined : fileOf(path)?.id;
      const given = id === undefined ? target : { ...target, id };
      new Promise((resolve) => resolve(handler(given, details))).then(
        () => settle(false),
        () => settle(true),
      );
    };

    // By row key, not line number: hunks a turn merged can number the same lines. A line holds the text it was asked
    // for, so a streamed line that grew is asked for again; one the highlighter failed on holds no tokens. A file
    // whose text changed moves to its next version, and its lines keep their tokens until they're asked for again.
    type Line = { text: string; version: number; tokens: readonly Token[] | undefined };
    type Side = { busy: boolean; version: number; lines: Map<string, Line> };
    const sides = new Map<string, Record<"old" | "new", Side>>();
    const newSide = (): Side => ({ busy: false, version: 0, lines: new Map() });
    const sideOf = (path: string, side: "old" | "new") => {
      const both = sides.get(path) ?? { old: newSide(), new: newSide() };
      sides.set(path, both);
      return both[side];
    };
    const outdate = (path: string) => {
      const both = sides.get(path);
      if (!both) return;
      both.old.version++;
      both.new.version++;
    };
    // The same array while the layout stays, or a part that draws from it would draw again each time it's read.
    const headers = new Map<
      string,
      { layout: "unified" | "split"; t: Translate<DiffMessages>; columns: readonly DiffColumn[] }
    >();
    const columns = (path: string) => {
      const layout = layoutOf(store.get());
      const t = translate();
      const known = headers.get(path);
      if (known?.layout === layout && known.t === t) return known.columns;
      // Keyed by path too, since a part's key is unique in the component.
      const next = LAYOUT_COLUMNS[layout].map((column) => ({
        key: `${path}#${column}`,
        name: t(COLUMNS[column] ?? "code"),
      }));
      headers.set(path, { layout, t, columns: next });
      return next;
    };
    const forget = (path: string) => {
      for (const known of [sides, tables, laidOut, headers]) known.delete(path);
    };
    const tokensOf = (path: string, row: DiffRow) => {
      const line = sideOf(path, row.kind === "remove" ? "old" : "new").lines.get(row.key);
      return line?.text === row.text ? line.tokens : undefined;
    };

    const sideRows = new WeakMap<DiffRows, Record<"old" | "new", readonly DiffRow[]>>();
    const rowsOf = (path: string, side: "old" | "new") => {
      const source = parsed.get(path);
      if (!source) return [];
      let rows = sideRows.get(source);
      if (!rows) {
        const all = unfolded([...source.hunks.flatMap((hunk) => [...hunk.gap, ...hunk.rows]), ...source.end]);
        rows = {
          old: all.filter((row) => row.kind !== "add"),
          new: all.filter((row) => row.kind !== "remove"),
        };
        sideRows.set(source, rows);
      }
      return rows[side];
    };

    /** Asks for the lines from `first` on, with those before it for context. One request a side at a time. */
    const request = (path: string, side: "old" | "new", first: string) => {
      const { highlight: resolve, files = [] } = context.options();
      const status = sideOf(path, side);
      const all = rowsOf(path, side);
      const at = all.length > CHUNK ? all.findIndex((row) => row.key === first) : 0;
      if (!resolve || status.busy || at < 0) return;
      const from = Math.max(0, at - LEAD);
      const rows = all.slice(from, at + CHUNK);
      const code = rows.map((row) => (row.text.length > LONG_LINE ? "" : row.text)).join("\n");
      const settle = (result: Token[]) => {
        if (destroyed) return;
        status.busy = false;
        const lines = tokenLines(result);
        rows.slice(at - from).forEach((row, i) => {
          const tokens = lines[at - from + i];
          // Late, for text the file no longer has: a guess for a line without colors, never in place of any.
          if (version !== status.version && (!tokens || status.lines.get(row.key)?.tokens)) return;
          status.lines.set(row.key, { text: row.text, version, tokens });
        });
        show();
      };
      const { version } = status;
      status.busy = true;
      resolve(code, files.find((file) => file.path === path)?.language).then(settle, () => settle([]));
    };

    // Files whose lines are in the page: a Change Review opens every file and shows one.
    const viewports = new Set<string>();
    /** Asks for the first line in view that each side of an open file has no tokens for. */
    const highlight = () => {
      if (!context.options().highlight) return;
      for (const path of store.get().open) {
        if (!viewports.has(path)) continue;
        const asked = { old: false, new: false };
        for (const entry of drawn.get(path) ?? []) {
          for (const row of [entry.row, entry.old, entry.new]) {
            if (!row || row.lines) continue;
            const side = row.kind === "remove" ? "old" : "new";
            const { version, lines } = sideOf(path, side);
            const line = lines.get(row.key);
            if (asked[side] || (line?.text === row.text && line.version === version)) continue;
            asked[side] = true;
            request(path, side, row.key);
          }
        }
      }
    };

    context.onOptions(update);
    context.onDestroy(() => {
      destroyed = true;
    });
    update();

    const expandRun = (path: string, row: string) => {
      expanded.add(`${path}#${row}`);
      expansions++;
      show();
    };

    const setView: DiffApi["setView"] = (view, event) => {
      const next = diffView({ ...store.get().view, ...view });
      if (next === diffView(store.get().view)) return false;
      // The host may write to what it's given, and `diffView` shares its views, so it gets a copy.
      const given = { ...next };
      const accepted = change(
        "view",
        given,
        event ? { reason: "view-press", event } : { reason: "imperative" },
      );
      if (store.get().view === given) store.set({ view: next });
      return accepted;
    };

    const setOpen: DiffApi["setOpen"] = (path, open, { reason = "imperative", event } = {}) => {
      const state = store.get();
      if (!state.paths.includes(path) || state.open.includes(path) === open) return false;
      const next = open ? [...state.open, path] : state.open.filter((each) => each !== path);
      const accepted = change("open", next, event ? { reason, event } : { reason });
      if (accepted && !open) store.set({ closing: [...store.get().closing, path] });
      return accepted;
    };

    const list = createListFocus<DiffState, FileProps>(context, { slot: "file-trigger" });

    const pathOf = (name: string) =>
      filesByPath.has(name) ? name : context.options().files?.find((file) => file.id === name)?.path;
    const onLine = (row: DiffRow | undefined, side: "old" | "new", line: number) =>
      row !== undefined &&
      !row.lines &&
      (side === "new"
        ? row.kind !== "remove" && row.newLine === line
        : row.kind !== "add" && row.oldLine === line);
    /** Shows the folded run that holds a line, so its row is in the table. */
    const unfoldLine = (path: string, side: "old" | "new", line: number) => {
      const run = tableOf(path).entries.find(
        ({ row }) => row?.lines && unfolded(row.lines).some((each) => onLine(each, side, line)),
      );
      if (run?.row) expandRun(path, run.row.key);
    };
    /** Scrolls to a line's row, or the file's, a frame at a time until its file's rows are in the page. */
    const scrollToLine = (path: string, line: number | undefined, side: "old" | "new") => {
      let jumped = false;
      const attempt = (left: number) => {
        if (destroyed) return;
        if (line === undefined) {
          const row = context.element("file", path);
          if (row) return row.scrollIntoView({ block: "nearest" });
        } else {
          const entries = entriesOf(path);
          const index = entries.findIndex(
            (entry) =>
              entry.kind !== "change" &&
              [entry.row, entry.old, entry.new].some((row) => onLine(row, side, line)),
          );
          const entry = entries[index];
          if (!entry) return;
          const virtual = virtuals.get(path);
          if (virtual && !jumped) {
            jumped = true;
            virtual.scrollToIndex(index, { align: "center" });
          }
          const row = context.element("line", entry.kind === "pair" ? `${entry.key}|${side}` : entry.key);
          if (row) return row.scrollIntoView({ block: "center" });
        }
        if (left > 0 && typeof requestAnimationFrame === "function")
          requestAnimationFrame(() => attempt(left - 1));
      };
      attempt(30);
    };
    const reveal: DiffApi["reveal"] = (name, line, side = "new") => {
      const path = pathOf(name);
      if (path === undefined) return false;
      if (!store.get().open.includes(path) && !setOpen(path, true)) return false;
      if (line !== undefined) unfoldLine(path, side, line);
      scrollToLine(path, line, side);
      return true;
    };

    const api: DiffApi = {
      writeComment: (body: string) => comments?.writeComment(body),
      submitComment: () => comments?.submitComment(),
      reveal,
      startComment: (name, line, side = "new") => {
        const path = pathOf(name);
        if (path === undefined || !context.options().onComment) return false;
        if (line === undefined) {
          api.pressFileComment(path);
          return store.get().open.includes(path);
        }
        if (fileOf(path)?.loaded !== false && !rowsOf(path, side).some((row) => onLine(row, side, line)))
          return false;
        lineOnOpen = { path, line, side };
        if (!store.get().open.includes(path) && !setOpen(path, true)) {
          lineOnOpen = undefined;
          return false;
        }
        unfoldLine(path, side, line);
        openFileComment();
        scrollToLine(path, line, side);
        return true;
      },
      pressFileComment: (path, event) => {
        commentOnOpen = path;
        if (!store.get().open.includes(path) && !setOpen(path, true, { reason: "trigger-press", event })) {
          commentOnOpen = undefined;
          return;
        }
        openFileComment();
      },
      get keep() {
        const { canKeep, streaming, paths } = store.get();
        return canKeep && !streaming && paths.length > 0
          ? (path?: string, index?: number, event?: Event) => run("keep", targetOf(path, index), event, false)
          : undefined;
      },
      get undo() {
        const { canUndo, streaming, paths } = store.get();
        return canUndo && !streaming && paths.length > 0
          ? (path?: string, index?: number, event?: Event) => run("undo", targetOf(path, index), event, false)
          : undefined;
      },
      get open() {
        const { paths, open } = store.get();
        return paths.some((path) => !open.includes(path)) ? (path: string) => setOpen(path, true) : undefined;
      },
      get expandAll() {
        const runs = store
          .get()
          .paths.flatMap((path) =>
            tableOf(path).entries.flatMap(({ row }) => (row?.lines ? `${path}#${row.key}` : [])),
          );
        if (runs.length === 0) return undefined;
        return () => {
          for (const run of runs) expanded.add(run);
          expansions++;
          show();
        };
      },
      get copy() {
        if (store.get().paths.length === 0) return undefined;
        return (path: string) => {
          const file = fileOf(path);
          if (!file || file.loaded === false) return Promise.resolve(false);
          const view = store.get().files[path];
          const text =
            file.patch ??
            (file.hunks
              ? formatPatch({
                  oldFileName: view?.oldPath ?? path,
                  newFileName: path,
                  oldHeader: undefined,
                  newHeader: undefined,
                  hunks: file.hunks.map((hunk) => ({ ...hunk, lines: [...hunk.lines] })),
                })
              : createTwoFilesPatch(
                  view?.oldPath ?? path,
                  path,
                  file.before ?? "",
                  file.after ?? "",
                  "",
                  "",
                  {
                    context: 3,
                  },
                ));
          return copy(text);
        };
      },
      setOpen,
      expand: (key) => {
        const line = store.get().lines[key];
        if (line?.kind === "collapsed") expandRun(lineKey(key), line.row);
      },
      getView: () => ({ ...store.get().view }),
      setView,
      setConfirming: (confirming) => {
        const state = store.get();
        if (state.allWorking || state.confirming === confirming) return;
        allError = undefined;
        store.set({ confirming, allError: "" });
      },
      list,
      recovery: createFocusRecovery({
        fallback: ({ key, el }) => {
          const slot = el.getAttribute("data-slot") ?? "";
          if (slot.includes("change-"))
            return context.element("change-outcome", key) ?? context.element("change", key);
          if (slot.includes("file-")) {
            return context.element("file-outcome", key) ?? context.element("file-trigger", key);
          }
          if (slot.includes("undo-all-confirm") || slot.includes("undo-all-cancel")) {
            return context.element("undo-all") ?? context.element("summary-outcome");
          }
          return context.element("undo-all-cancel") ?? context.element("summary-outcome");
        },
      }),
      runRecovery: createFocusRecovery({
        fallback: ({ key }) => context.element("viewport", lineKey(key)),
      }),
      toggleRecovery: createFocusRecovery({ fallback: () => context.element("whitespace-toggle") }),
      bindContent: (el, path) =>
        bindStepPanel(el, {
          isOpen: () => store.get().open.includes(path),
          isExiting: () => store.get().closing.includes(path),
          motion: () => store.get().motion,
          reveal: (event) => setOpen(path, true, { reason: "find-in-page", event }),
          trigger: () => context.element("file-trigger", path),
          subscribe: store.subscribe,
          exited: () => store.set({ closing: store.get().closing.filter((each) => each !== path) }),
        }),
      bindRoot: (el) => {
        rootBound = true;
        loadOpenFiles();
        let known = 0;
        const sizes = new ResizeObserver(([entry]) => {
          const inline = entry?.contentBoxSize[0]?.inlineSize ?? 0;
          // Hidden, it has no width to go by, and a streamed line changes only its height.
          if (inline === 0 || inline === known) return;
          known = inline;
          const needed = getComputedStyle(el).getPropertyValue("--kind-diff-split-width");
          // Unregistered in a shadow root that holds the stylesheet alone, so it can be missing or in other units.
          store.set({ wide: inline >= (needed.endsWith("px") ? Number.parseFloat(needed) : SPLIT_WIDTH) });
        });
        sizes.observe(el);
        return () => {
          rootBound = false;
          sizes.disconnect();
        };
      },
      bindViewport: (el, path) => {
        // Follows the end only while the file streams, so opening a run near the end doesn't jump to it.
        const stick = createStickToBottom();
        const isWindow = () => ownValue(store.get().windows, path) !== undefined;
        const entryAt = (index: number) => entriesOf(path)[index];
        const outer = () => context.options().scroller;
        const virtual = createVirtualizer({
          // In an outer scroller, the rows start where this file's box sits in it.
          get scrollMargin() {
            const scroller = outer();
            if (!scroller) return 0;
            // Layout offsets don't move as anything scrolls, so neither does the margin.
            return pageTop(el) + el.clientTop - pageTop(scroller) - scroller.clientTop;
          },
          count: () => (isWindow() ? entriesOf(path).length : 0),
          estimate: (index) => heightOf(entryAt(index)),
          key: (index) => entryAt(index)?.key ?? String(index),
          overscan: OVERSCAN,
          keep: () => {
            const index = held === undefined ? -1 : entriesOf(path).findIndex(({ key }) => key === held);
            return index > -1 ? [index] : [];
          },
          findable: (index) => {
            const entry = entryAt(index);
            return entry ? entryText(entry) : "";
          },
        });
        let unstick: (() => void) | undefined;
        let connected: { findable: boolean; scroller: HTMLElement; disconnect: () => void } | undefined;
        const connect = () => {
          // The host's scroller is the host's to follow.
          const streaming = store.get().files[path]?.streaming === true;
          const follows = streaming && !outer();
          if (follows && !unstick) unstick = stick.connect(el);
          if (!follows && unstick) {
            // A frame later, so it follows the lines that came with the end.
            requestAnimationFrame(unstick);
            unstick = undefined;
          }
          const window = ownValue(store.get().windows, path);
          const findable = window !== undefined && !streaming && window.rows <= FINDABLE_LIMIT;
          const scroller = outer() ?? el;
          if (connected && (!window || connected.findable !== findable || connected.scroller !== scroller)) {
            connected.disconnect();
            connected = undefined;
            virtuals.delete(path);
          }
          if (window && !connected) {
            virtuals.set(path, virtual);
            connected = { findable, scroller, disconnect: virtual.connect(scroller, { findable }) };
            show();
          }
        };
        const unlisten = virtual.subscribe(() => {
          const found = virtual.items().find((item) => item.found);
          const entry = found && entryAt(found.index);
          if (entry?.row?.lines) expandRun(path, entry.row.key);
          else show();
        });
        viewports.add(path);
        connect();
        highlight();
        const unsubscribe = store.subscribe(connect);
        return () => {
          unsubscribe();
          unlisten();
          unstick?.();
          connected?.disconnect();
          virtuals.delete(path);
          viewports.delete(path);
        };
      },
      bindRow: (el, key) => {
        rowElements.set(key, { el });
        measure(key);
        return () => {
          const row = rowElements.get(key);
          // A row drawn again in another layout may have taken its key first.
          if (row?.el !== el) return;
          row.unmeasure?.();
          rowElements.delete(key);
        };
      },
      holdRow: (key) => {
        held = key;
      },
      columns,
      getPaths: () => store.get().paths,
      inContent: (path, node) => context.element("file-content", path)?.contains(node) ?? false,
      shortcut: (event, path, index) => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
        const key = event.key.toLowerCase();
        if (key !== "k" && key !== "u") return;
        const action: DiffAction = key === "k" ? "keep" : "undo";
        const options = context.options();
        if (!(action === "keep" ? options.onKeep : options.onUndo)) return;
        event.preventDefault();
        run(action, { path, ...(index !== undefined && { change: index }) }, event, true);
      },
      get comment() {
        return store.get().canComment ? comments?.comment : undefined;
      },
      get reply() {
        return store.get().canComment && comments?.hasThreads() ? comments.reply : undefined;
      },
      get resolve() {
        return store.get().canResolve && comments?.hasThreads(false) ? comments.resolve : undefined;
      },
      get reopen() {
        return store.get().canResolve && comments?.hasThreads(true) ? comments.reopen : undefined;
      },
      get comments() {
        return comments;
      },
    };
    return api;
  },
  slots: (slot) => ({
    root: slot({
      selects: outside,
      role: "region",
      attrs: (state) => ({
        "aria-label": state.label,
        "aria-busy": state.pending ? "true" : undefined,
        "data-single": state.single ? "" : undefined,
        "data-streaming": state.streaming ? "" : undefined,
        "data-layout": layoutOf(state),
        "data-wrap": state.view.wrap || layoutOf(state) === "split" ? "" : undefined,
        "data-motion": state.motion,
        "data-outer-scroll": state.outerScroll ? "" : undefined,
        // UI SDK marks a whole component, so every Diff action asks the person while Undo is offered.
        "data-agent-confirm": state.agentConfirm && state.canUndo ? state.t("undoConfirmation") : undefined,
      }),
      bind: (el, { api }) => api.bindRoot(el),
    }),
    summary: slot({
      selects: outside,
      present: (state) => !state.single && state.paths.length > 0,
      attrs: (state) => ({
        "data-reviewed": state.summary.allReviewed ? "" : undefined,
        "data-confirming": state.confirming ? "" : undefined,
      }),
    }),
    "summary-title": slot<BaseSlotProps, Text>({
      selects: outside,
      role: "heading",
      state: (state) => ({ text: state.summary.title }),
      attrs: () => ({ "aria-level": "3" }),
    }),
    "summary-counts": slot<BaseSlotProps, Counts>({
      selects: outside,
      present: (state) => state.summary.counts !== "",
      state: (state) => countsOf(state.summary.added, state.summary.removed, state.summary.countsName),
    }),
    "summary-mark": slot({
      selects: outside,
      present: (state) => state.streaming,
      attrs: (state) => ({
        "aria-hidden": "true",
        "data-status-mark": "",
        "data-status": "running",
        "data-motion": state.motion,
      }),
    }),
    "summary-progress": slot<BaseSlotProps, Text>({
      selects: outside,
      present: (state) => state.summary.progress !== "" && !state.summary.allReviewed,
      state: (state) => ({ text: state.summary.progress }),
    }),
    // "3 kept, 1 undone" once every change is reviewed. A Tab stop, so focus has somewhere to go when Keep all and
    // Undo all leave.
    "summary-outcome": slot<BaseSlotProps, Text>({
      selects: outside,
      focus: "tab-stop",
      present: (state) => state.summary.allReviewed,
      state: (state) => ({ text: state.summary.progress }),
      attrs: () => ({ tabindex: "0" }),
    }),
    "summary-actions": slot({
      selects: outside,
      present: (state) => !state.streaming && !state.summary.allReviewed && (state.canKeep || state.canUndo),
    }),
    "undo-all": slot<BaseSlotProps, Text>({
      selects: outside,
      role: "button",
      focus: "native",
      present: (state) => state.canUndo && !state.confirming && state.summary.undecided > 0,
      press: ({ api, store }) => {
        if (!store.get().allWorking) api.setConfirming(true);
      },
      state: (state) => ({ text: state.t("undoAll") }),
      attrs: (state) => buttonAttrs("ghost", state.allWorking !== null),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    "keep-all": slot<BaseSlotProps, Text>({
      selects: outside,
      role: "button",
      focus: "native",
      present: (state) => state.canKeep && !state.confirming && state.summary.undecided > 0,
      press: ({ api }, event) => api.keep?.(undefined, undefined, event),
      state: (state) => ({ text: state.t("keepAll") }),
      attrs: (state) => ({
        ...buttonAttrs("secondary", state.allWorking !== null),
        "data-pending": state.allWorking === "keep" ? "" : undefined,
      }),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    "undo-all-question": slot<BaseSlotProps, { text: string; warning: string }>({
      selects: outside,
      present: (state) => state.confirming,
      state: (state) => ({ text: state.summary.question, warning: state.t("cantBeUndone") }),
    }),
    "undo-all-cancel": slot<BaseSlotProps, Text>({
      selects: outside,
      role: "button",
      focus: "native",
      present: (state) => state.confirming,
      press: ({ api }) => api.setConfirming(false),
      state: (state) => ({ text: state.t("cancel") }),
      attrs: (state) => buttonAttrs("ghost", state.allWorking !== null),
      on: {
        keydown: (event, { api }) => {
          if ((event as KeyboardEvent).key !== "Escape") return;
          // Handled, so a component around the Diff, like a folded Change Review, leaves the key alone.
          event.preventDefault();
          api.setConfirming(false);
        },
      },
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    "undo-all-confirm": slot<BaseSlotProps, Text>({
      selects: outside,
      role: "button",
      focus: "native",
      present: (state) => state.confirming,
      press: ({ api }, event) => api.undo?.(undefined, undefined, event),
      state: (state) => ({ text: state.t("undoAll") }),
      attrs: (state) => ({
        ...buttonAttrs("danger", state.allWorking !== null),
        "data-pending": state.allWorking === "undo" ? "" : undefined,
      }),
      on: {
        keydown: (event, { api }) => {
          if ((event as KeyboardEvent).key !== "Escape") return;
          // Handled, so a component around the Diff, like a folded Change Review, leaves the key alone.
          event.preventDefault();
          api.setConfirming(false);
        },
      },
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    "summary-error": slot<BaseSlotProps, Text>({
      selects: outside,
      present: (state) => state.allError !== "",
      state: (state) => ({ text: state.allError }),
    }),
    // Above several files, or in a single file's row.
    tools: slot({
      selects: selects<DiffState, DiffApi, BaseSlotProps>({ ...unread, ...unreadSummary }),
      role: "group",
      present: (state) => !state.single || (state.paths[0] && state.files[state.paths[0]]?.note) === "",
      attrs: (state) => ({ "aria-label": state.t("view") }),
    }),
    "split-toggle": slot({
      selects: ofView,
      role: "button",
      focus: "native",
      present: (state) => state.wide,
      press: ({ api, store }, event) =>
        api.setView({ layout: store.get().view.layout === "split" ? "unified" : "split" }, event),
      attrs: (state) => toggleAttrs(state.t("splitView"), "split", state.view.layout === "split"),
      bind: (el, part) => part.api.toggleRecovery.bind(el, part),
    }),
    // The split layout always wraps, so it has nothing to turn off there.
    "wrap-toggle": slot({
      selects: ofView,
      role: "button",
      focus: "native",
      present: (state) => layoutOf(state) === "unified",
      press: ({ api, store }, event) => api.setView({ wrap: !store.get().view.wrap }, event),
      attrs: (state) => toggleAttrs(state.t("wrapLines"), "wrap", state.view.wrap),
      bind: (el, part) => part.api.toggleRecovery.bind(el, part),
    }),
    "whitespace-toggle": slot({
      selects: ofView,
      role: "button",
      focus: "native",
      press: ({ api, store }, event) =>
        api.setView({ ignoreWhitespace: !store.get().view.ignoreWhitespace }, event),
      attrs: (state) => toggleAttrs(state.t("ignoreWhitespace"), "whitespace", state.view.ignoreWhitespace),
    }),
    list: slot<BaseSlotProps, { paths: readonly string[] }>({
      selects: selects<DiffState, DiffApi, BaseSlotProps>({
        files: [],
        lines: [],
        changes: [],
        tables: [],
        windows: [],
        places: [],
      }),
      role: "list",
      state: (state) => ({ paths: state.paths }),
    }),
    file: slot<FromFile, { file: DiffFileView | undefined; single: boolean; canComment: boolean }>({
      props: { value: "string" },
      selects: ownFile,
      role: "listitem",
      state: (state, { key }) => ({
        file: state.files[key],
        single: state.single,
        canComment: state.canComment,
      }),
      attrs: (state, { key }) => {
        const file = state.files[key];
        return {
          "data-status": file?.status,
          "data-decision": file?.decision,
          "data-working": file?.working,
          "data-streaming": file?.streaming ? "" : undefined,
          "data-open": state.open.includes(key) ? "" : undefined,
        };
      },
      on: {
        // K and U on the row's own controls, not inside its lines, where a change's header takes them.
        keydown: (event, { api, key }) => {
          if (api.inContent(key, event.target as Node)) return;
          api.shortcut(event as KeyboardEvent, key);
        },
      },
    }),
    "file-trigger": slot<FromFile>({
      props: fromFile,
      selects: ownFile,
      role: "button",
      focus: "roving",
      press: ({ api, store, key }, event) =>
        api.setOpen(key, !store.get().open.includes(key), { reason: "trigger-press", event }),
      attrs: (state, part) => {
        const open = state.open.includes(part.key);
        return {
          type: "button",
          tabindex: part.api.list.roving.tabIndex(state, part),
          "aria-expanded": open ? "true" : "false",
          "aria-controls": `${part.id}-content`,
          "aria-keyshortcuts": state.files[part.key]?.actionable ? "K U" : undefined,
          "data-open": open ? "" : undefined,
        };
      },
      on: {
        keydown: (event, { api, el }) => {
          if (el && event.target === el) api.list.roving.keydown(event as KeyboardEvent, el);
        },
      },
      bind: (el, part) => {
        const unbind = part.api.list.roving.bind(el, part);
        const unrecover = part.api.list.recovery.bind(el, part);
        return () => {
          unbind();
          unrecover();
        };
      },
    }),
    "file-path": slot<FromFile, Text>({
      props: fromFile,
      selects: ownFile,
      state: (state, { key }) => ({ text: state.files[key]?.path ?? "" }),
    }),
    "file-old-path": slot<FromFile, Text>({
      props: fromFile,
      selects: ownFile,
      present: (state, { key }) => state.files[key]?.oldPath !== undefined,
      state: (state, { key }) => ({
        text: state.t("renamedFrom", { path: state.files[key]?.oldPath ?? "" }),
      }),
    }),
    "file-status": slot<FromFile, Text>({
      props: fromFile,
      selects: ownFile,
      present: (state, { key }) => (state.files[key]?.statusText ?? "") !== "",
      state: (state, { key }) => ({ text: state.files[key]?.statusText ?? "" }),
    }),
    "file-counts": slot<FromFile, Counts>({
      props: fromFile,
      selects: ownFile,
      present: (state, { key }) => (state.files[key]?.counts ?? "") !== "",
      state: (state, { key }) => {
        const file = state.files[key];
        return countsOf(file?.added ?? 0, file?.removed ?? 0, file?.countsName ?? "");
      },
    }),
    "file-mark": slot<FromFile>({
      props: fromFile,
      selects: ownFile,
      present: (state, { key }) => state.files[key]?.streaming === true,
      attrs: (state) => ({
        "aria-hidden": "true",
        "data-status-mark": "",
        "data-status": "running",
        "data-motion": state.motion,
      }),
    }),
    // Keeps its width whatever it holds, so Keep and Undo appearing on hover move nothing.
    "file-actions": slot<FromFile>({
      props: fromFile,
      selects: ownFile,
      present: (state) => state.canKeep || state.canUndo,
      attrs: (state, { key }) => ({
        "data-actionable": state.files[key]?.actionable ? "" : undefined,
        // How many buttons the row holds, which sizes the room it keeps for them.
        "data-actions": String(Number(state.canKeep) + Number(state.canUndo)),
      }),
    }),
    "file-undo": slot<FromFile, Text>({
      props: fromFile,
      selects: ownFile,
      role: "button",
      focus: "native",
      present: (state, { key }) => state.canUndo && state.files[key]?.actionable === true,
      press: ({ api, key }, event) => api.undo?.(key, undefined, event),
      state: (state) => ({ text: state.undoLabel }),
      attrs: (state, { key }) => ({
        ...buttonAttrs("ghost"),
        "aria-label": state.t("targetFile", { action: state.undoLabel, path: key }),
        "aria-keyshortcuts": "U",
        "data-diff-icon": "undo",
      }),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    "file-keep": slot<FromFile, Text>({
      props: fromFile,
      selects: ownFile,
      role: "button",
      focus: "native",
      present: (state, { key }) => state.canKeep && state.files[key]?.actionable === true,
      press: ({ api, key }, event) => api.keep?.(key, undefined, event),
      state: (state) => ({ text: state.keepLabel }),
      attrs: (state, { key }) => ({
        ...buttonAttrs("ghost"),
        "aria-label": state.t("targetFile", { action: state.keepLabel, path: key }),
        "aria-keyshortcuts": "K",
        "data-diff-icon": "keep",
      }),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    // "Kept", "Undone", "Keeping…" or "Undoing…" in the buttons' place. A Tab stop, so focus moves here from a
    // pressed button.
    "file-outcome": slot<FromFile, { text: string; working: boolean }>({
      props: fromFile,
      selects: ownFile,
      focus: "tab-stop",
      present: (state, { key }) => Boolean(state.files[key]?.decision || state.files[key]?.working),
      state: (state, { key }) => ({
        text: state.files[key]?.outcome ?? "",
        working: state.files[key]?.working !== undefined,
      }),
      attrs: (state, { key }) => ({
        tabindex: "0",
        "data-state": state.files[key]?.decision ?? (state.files[key]?.working ? "working" : undefined),
      }),
    }),
    "file-error": slot<FromFile, Text>({
      props: fromFile,
      selects: ownFile,
      present: (state, { key }) => (state.files[key]?.error ?? "") !== "",
      state: (state, { key }) => ({ text: state.files[key]?.error ?? "" }),
    }),
    "file-content": slot<FromFile>({
      props: fromFile,
      selects: ownFile,
      attrs: (state, part) => {
        const open = state.open.includes(part.key);
        return {
          id: `${part.id}-content`,
          "data-motion": state.motion,
          "data-open": open ? "" : undefined,
          ...hiddenAttrs(open || state.closing.includes(part.key), true),
        };
      },
      bind: (el, { api, key }) => api.bindContent(el, key),
    }),
    "file-header-actions": slot<FromFile, { path: string }>({
      props: fromFile,
      selects: outside,
      state: (_state, { key }) => ({ path: key }),
    }),
    "file-comment": slot<FromFile, Text>({
      props: fromFile,
      selects: ownFile,
      present: (state) => state.canComment,
      role: "button",
      focus: "native",
      state: (state) => ({ text: state.t("comment") }),
      attrs: (state, { key }) => ({
        ...buttonAttrs("ghost"),
        "aria-label": state.t("commentOnFile", { path: key }),
      }),
      press: ({ api, key }, event) => api.pressFileComment(key, event),
    }),
    "file-note": slot<FromFile, Text>({
      props: fromFile,
      selects: ownFile,
      present: (state, { key }) => (state.files[key]?.note ?? "") !== "",
      state: (state, { key }) => ({ text: state.files[key]?.note ?? "" }),
      attrs: () => ({ role: "status" }),
    }),
    // A Tab stop, so the keyboard can scroll a long file, as Conversation's viewport does.
    viewport: slot<FromFile & ScrollViewportProps>({
      props: { ...fromFile, ...scrollViewportProps },
      selects: own<FromFile & ScrollViewportProps>("viewport"),
      focus: "tab-stop",
      present: (state, { key }) => !state.files[key]?.note || (state.tables[key]?.length ?? 0) > 0,
      attrs: (state, { key, props }) => ({
        tabindex: scrollTabIndex(props),
        "aria-label": key,
        "data-line-numbers": state.files[key]?.lineNumbers === false ? undefined : "",
        style: css({ "--kind-diff-digits": String(state.files[key]?.digits ?? 1) }),
      }),
      bind: (el, { api, key }) => api.bindViewport(el, key),
    }),
    table: slot<FromFile, { rows: readonly DiffTableRow[]; columns: readonly DiffColumn[] }>({
      props: fromFile,
      selects: own<FromFile>("tables"),
      role: "table",
      state: (state, { api, key }) => ({
        rows: state.tables[key] ?? [],
        columns: api.columns(key),
      }),
      attrs: (state, { key }) => {
        const window = ownValue(state.windows, key);
        return {
          "aria-label": key,
          "aria-rowcount": window && String(window.rows + 1),
          "data-windowed": window ? "" : undefined,
          style:
            window &&
            css({
              "--kind-diff-table-height": `${window.height}px`,
              "--kind-diff-columns": String(window.columns),
            }),
        };
      },
    }),
    // Column headers for screen readers; the stylesheet hides them.
    head: slot<FromFile>({ props: fromFile, selects: outside, role: "row" }),
    column: slot<{ value?: string } & BaseSlotProps, Text>({
      props: { value: "string" },
      selects: outside,
      role: "columnheader",
      state: (state, { key }) => {
        const column = COLUMNS[key.slice(key.lastIndexOf("#") + 1)];
        return { text: column ? state.t(column) : "" };
      },
    }),
    change: slot<FromLine>({
      props: { value: "string" },
      selects: ownChange,
      role: "row",
      attrs: (state, { key }) => {
        const view = state.changes[key];
        return {
          "data-decision": view?.decision,
          "data-working": view?.working,
          "data-actionable": view?.actionable ? "" : undefined,
          ...placeAttrs(state, key),
        };
      },
      on: {
        keydown: (event, { api, store, key }) => {
          const view = store.get().changes[key];
          if (view) api.shortcut(event as KeyboardEvent, view.path, view.index);
        },
        focusin: (_, { api, key }) => api.holdRow(key),
        focusout: (_, { api }) => api.holdRow(undefined),
      },
      bind: (el, { api, key }) => api.bindRow(el, key),
    }),
    "change-title": slot<FromLine, Text>({
      props: fromChange,
      selects: ownChange,
      role: "cell",
      state: (state, { key }) => ({ text: state.changes[key]?.title ?? "" }),
      attrs: () => ({ "aria-colspan": "4" }),
    }),
    "change-undo": slot<FromLine, Text>({
      props: fromChange,
      selects: ownChange,
      role: "button",
      focus: "native",
      present: (state, { key }) => state.canUndo && state.changes[key]?.actionable === true,
      press: ({ api, store, key }, event) => {
        const view = store.get().changes[key];
        if (view) api.undo?.(view.path, view.index, event);
      },
      state: (state) => ({ text: state.undoLabel }),
      attrs: (state, { key }) => ({
        ...buttonAttrs("ghost"),
        "aria-label": state.t("targetChange", {
          action: state.undoLabel,
          index: (state.changes[key]?.index ?? 0) + 1,
        }),
        "aria-keyshortcuts": "U",
        "data-diff-icon": "undo",
      }),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    "change-keep": slot<FromLine, Text>({
      props: fromChange,
      selects: ownChange,
      role: "button",
      focus: "native",
      present: (state, { key }) => state.canKeep && state.changes[key]?.actionable === true,
      press: ({ api, store, key }, event) => {
        const view = store.get().changes[key];
        if (view) api.keep?.(view.path, view.index, event);
      },
      state: (state) => ({ text: state.keepLabel }),
      attrs: (state, { key }) => ({
        ...buttonAttrs("ghost"),
        "aria-label": state.t("targetChange", {
          action: state.keepLabel,
          index: (state.changes[key]?.index ?? 0) + 1,
        }),
        "aria-keyshortcuts": "K",
        "data-diff-icon": "keep",
      }),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    "change-outcome": slot<FromLine, { text: string; working: boolean }>({
      props: fromChange,
      selects: ownChange,
      focus: "tab-stop",
      present: (state, { key }) => Boolean(state.changes[key]?.decision || state.changes[key]?.working),
      state: (state, { key }) => ({
        text: state.changes[key]?.outcome ?? "",
        working: state.changes[key]?.working !== undefined,
      }),
      attrs: (state, { key }) => ({
        tabindex: "0",
        "data-state": state.changes[key]?.decision ?? (state.changes[key]?.working ? "working" : undefined),
      }),
    }),
    "change-error": slot<FromLine, Text>({
      props: fromChange,
      selects: ownChange,
      present: (state, { key }) => (state.changes[key]?.error ?? "") !== "",
      state: (state, { key }) => ({ text: state.changes[key]?.error ?? "" }),
    }),
    // The old line beside the new one, each a line of its own.
    pair: slot<FromLine, { old: string; new: string }>({
      props: { value: "string" },
      selects: own<FromLine>("places"),
      role: "row",
      state: (_, { key }) => ({ old: `${key}|old`, new: `${key}|new` }),
      attrs: (state, { key }) => placeAttrs(state, key),
      bind: (el, { api, key }) => api.bindRow(el, key),
    }),
    line: slot<FromLine, { kind: DiffLineView["kind"]; side: DiffLineView["side"] }>({
      props: { value: "string" },
      selects: ownLine,
      // Inside a pair, which is the row.
      role: (state, { key }) => (state.lines[key]?.side ? "none" : "row"),
      roles: ["row", "none"],
      state: (state, { key }) => ({
        kind: state.lines[key]?.kind ?? "context",
        side: state.lines[key]?.side,
      }),
      attrs: (state, { key }) => {
        const line = state.lines[key];
        return {
          "data-kind": line?.kind,
          "data-side": line?.side,
          "data-undone": line?.undone ? "" : undefined,
          "data-selected": line?.selected ? "" : undefined,
          "data-motion": state.motion,
          ...placeAttrs(state, key),
        };
      },
      on: {
        focusin: (_, { api, key }) => api.holdRow(key),
        focusout: (_, { api }) => api.holdRow(undefined),
      },
      bind: (el, { api, key }) => api.bindRow(el, key),
    }),
    // A row header only where there's a number, since an empty header names nothing.
    "old-number": slot<FromLine, Text>({
      props: fromLine,
      selects: ownLine,
      role: (state, { key }) => (state.lines[key]?.oldLine === undefined ? "cell" : "rowheader"),
      roles: ["rowheader", "cell"],
      state: (state, { key }) => ({ text: String(state.lines[key]?.oldLine ?? "") }),
      attrs: (state, { key }) => ({ "data-line": state.lines[key]?.oldLine?.toString() }),
    }),
    "new-number": slot<FromLine, Text>({
      props: fromLine,
      selects: ownLine,
      role: (state, { key }) => (state.lines[key]?.newLine === undefined ? "cell" : "rowheader"),
      roles: ["rowheader", "cell"],
      state: (state, { key }) => ({ text: String(state.lines[key]?.newLine ?? "") }),
      attrs: (state, { key }) => ({ "data-line": state.lines[key]?.newLine?.toString() }),
    }),
    // Drawn from its attribute, so a copy holds only code; the code cell says the change in words, and draws the
    // sign itself in the split layout.
    sign: slot<FromLine, Text>({
      props: fromLine,
      selects: ownLine,
      role: "cell",
      state: () => ({ text: "" }),
      attrs: (state, { key }) => ({ "data-sign": SIGNS[state.lines[key]?.kind ?? "context"] ?? "" }),
    }),
    code: slot<FromLine, { line: DiffLineView | undefined }>({
      props: fromLine,
      selects: ownLine,
      role: "cell",
      state: (state, { key }) => ({ line: state.lines[key] }),
      attrs: (state, { key }) => {
        const line = state.lines[key];
        return {
          "aria-colspan": line?.kind === "collapsed" ? "4" : undefined,
          "data-sign": line?.side && (SIGNS[line.kind] ?? ""),
        };
      },
    }),
    // Named "Show 12 lines, unchanged lines after change 2", so its name says where they are.
    collapsed: slot<FromLine, Text>({
      props: fromLine,
      selects: ownLine,
      role: "button",
      focus: "native",
      present: (state, { key }) => state.lines[key]?.kind === "collapsed",
      press: ({ api, key }) => api.expand(key),
      state: (state, { key }) => ({ text: state.lines[key]?.show ?? "" }),
      attrs: (state, { key }) => {
        const line = state.lines[key];
        return {
          type: "button",
          "aria-label": line ? state.t("showContext", { show: line.show, where: line.where }) : undefined,
        };
      },
      bind: (el, part) => part.api.runRecovery.bind(el, part),
    }),
    // The run's lines, hidden until find in page matches one, which shows the run.
    "collapsed-text": slot<FromLine, Text>({
      props: fromLine,
      selects: ownLine,
      present: (state, { key }) => state.lines[key]?.kind === "collapsed",
      state: (state, { key }) => ({ text: state.lines[key]?.hiddenText ?? "" }),
      attrs: () => hiddenAttrs(false, true),
      bind: (el, { api, key }) =>
        bindFindable(el, { shown: () => false, findable: () => true, reveal: () => api.expand(key) }),
    }),

    // A line's comment button: one Tab stop for every line, arrows between them, Shift to select a range.
    "line-comment": slot<FromLine>({
      props: fromLine,
      selects: ownLine,
      role: "button",
      focus: "roving",
      present: (state, { key }) => state.canComment && state.lines[key]?.anchor !== undefined,
      press: ({ api, key }, event) => api.comments?.pressLine(key, event as MouseEvent),
      attrs: (state, part) => {
        const line = state.lines[part.key];
        const anchor = line?.anchor;
        return {
          type: "button",
          "aria-label":
            anchor &&
            state.t("commentOn", {
              range:
                anchor.side === "old"
                  ? state.t("oldLineRange", { range: state.t("line", { line: anchor.line }) })
                  : state.t("line", { line: anchor.line }),
            }),
          "aria-pressed": line?.selected ? "true" : "false",
          tabindex: part.api.comments?.lineFocus.roving.tabIndex(state, part),
        };
      },
      on: {
        keydown: (event, { el, api }) => {
          const key = event as KeyboardEvent;
          if (key.key === "Escape") {
            if (api.comments?.clearSelection()) key.preventDefault();
            return;
          }
          if (el) api.comments?.lineFocus.roving.keydown(key, el);
        },
      },
      bind: (el, part) => {
        const focus = part.api.comments?.lineFocus;
        if (!focus) return;
        const unbindFocus = focus.roving.bind(el, part);
        const unbindRecovery = focus.recovery.bind(el, part);
        return () => {
          unbindFocus();
          unbindRecovery();
        };
      },
    }),
    thread: slot<FromLine>({
      props: { value: "string" },
      selects: ownThread,
      role: "row",
      attrs: (state, { key }) => {
        const thread = state.threads[key];
        return {
          "data-resolved": thread?.resolved ? "" : undefined,
          "data-outdated": thread?.outdated ? "" : undefined,
          "data-collapsed": thread?.collapsed ? "" : undefined,
          ...placeAttrs(state, key),
        };
      },
      on: {
        focusin: (_, { api, key }) => api.holdRow(key),
        focusout: (_, { api }) => api.holdRow(undefined),
      },
      bind: (el, { api, key }) => api.bindRow(el, key),
    }),
    "thread-cell": slot<FromLine, { thread: DiffThreadView | undefined }>({
      props: fromThread,
      selects: ownThread,
      role: "cell",
      state: (state, { key }) => ({ thread: state.threads[key] }),
      attrs: () => ({ "aria-colspan": "4" }),
    }),
    // The thread's title, its status and how many comments, which opens and folds it.
    "thread-toggle": slot<FromLine, { title: string; status: string; count: string }>({
      props: fromThread,
      selects: ownThread,
      role: "button",
      focus: "native",
      press: ({ api, key }) => api.comments?.toggleThread(key),
      state: (state, { key }) => {
        const thread = state.threads[key];
        return { title: thread?.title ?? "", status: thread?.status ?? "", count: thread?.count ?? "" };
      },
      attrs: (state, { key }) => ({
        type: "button",
        "aria-expanded": state.threads[key]?.collapsed ? "false" : "true",
      }),
    }),
    "thread-comments": slot<FromLine, { comments: readonly string[] }>({
      props: fromThread,
      selects: ownThread,
      role: "list",
      present: (state, { key }) => state.threads[key]?.collapsed === false,
      state: (state, { key }) => ({ comments: state.threads[key]?.comments ?? [] }),
    }),
    comment: slot<FromLine, DiffCommentView>({
      props: { value: "string" },
      selects: own<FromLine>("comments"),
      role: "listitem",
      state: (state, { key }) => state.comments[key] ?? { author: "", body: "" },
    }),
    "comment-edit": slot<FromLine, Text>({
      props: { value: { kind: "string", from: "comment" } },
      selects: own<FromLine>("comments"),
      role: "button",
      focus: "native",
      state: (state) => ({ text: state.t("edit") }),
      present: (state, { key }) => state.comments[key]?.canEdit === true,
      press: ({ api, key }) => api.comments?.openEdit(key),
      attrs: (state, { key }) => buttonAttrs("ghost", state.comments[key]?.deleting),
    }),
    "comment-delete": slot<FromLine, Text>({
      props: { value: { kind: "string", from: "comment" } },
      selects: own<FromLine>("comments"),
      role: "button",
      focus: "native",
      state: (state) => ({ text: state.t("delete") }),
      present: (state, { key }) => state.comments[key]?.canDelete === true,
      press: ({ api, key }, event) => api.comments?.deleteComment(key, event),
      attrs: (state, { key }) => buttonAttrs("ghost", state.comments[key]?.deleting),
    }),
    "thread-reply": slot<FromLine, Text>({
      props: fromThread,
      selects: ownThread,
      role: "button",
      focus: "native",
      present: (state, { key }) =>
        state.canComment && state.threads[key]?.collapsed === false && state.composer?.thread !== key,
      press: ({ api, key }) => api.comments?.openReply(key),
      state: (state) => ({ text: state.t("reply") }),
      attrs: () => buttonAttrs("ghost"),
    }),
    "thread-resolve": slot<FromLine, Text>({
      props: fromThread,
      selects: ownThread,
      role: "button",
      focus: "native",
      present: (state, { key }) => state.canResolve && state.threads[key]?.collapsed === false,
      press: ({ api, key }, event) => api.comments?.resolveThread(key, event),
      state: (state, { key }) => ({ text: state.t(state.threads[key]?.resolved ? "reopen" : "resolve") }),
      attrs: (state, { key }) => buttonAttrs("ghost", state.threads[key]?.working === true),
      bind: (el, part) => part.api.comments?.threadRecovery.bind(el, part),
    }),
    composer: slot<FromLine>({
      props: { value: "string" },
      selects: ofComposer,
      role: "row",
      present: (state, { key }) => state.composer?.key === key,
      attrs: (state, { key }) => ({
        "data-working": state.composer?.working ? "" : undefined,
        ...placeAttrs(state, key),
      }),
      on: {
        focusin: (_, { api, key }) => api.holdRow(key),
        focusout: (_, { api }) => api.holdRow(undefined),
      },
      bind: (el, { api, key }) => api.bindRow(el, key),
    }),
    // Holds the Textarea, which the render layers load with the comments, and its buttons.
    "composer-cell": slot<
      FromLine,
      { composer: DiffComposerView | null; input: DiffComposerInputState | undefined }
    >({
      props: fromComposer,
      selects: ofComposer,
      role: "cell",
      state: (state, { api }) => ({ composer: state.composer, input: api.comments?.input() }),
      attrs: () => ({ "aria-colspan": "4" }),
      on: {
        input: (event, { api }) => {
          if (event.target instanceof HTMLTextAreaElement)
            api.comments?.writeComment(event.target.value, false);
        },
        keydown: (event, { api }) => {
          const key = event as KeyboardEvent;
          if (key.key === "Enter" && (key.metaKey || key.ctrlKey)) {
            key.preventDefault();
            api.comments?.submitComment(key, true);
          } else if (key.key === "Escape") {
            key.preventDefault();
            api.comments?.closeComposer();
          }
        },
      },
      bind: (el, part) => {
        const { comments } = part.api;
        if (!comments) return;
        const unbindFocus = comments.bindComposer(el);
        const unbindRecovery = comments.composerRecovery.bind(el, part);
        return () => {
          unbindFocus();
          unbindRecovery();
        };
      },
    }),
    "composer-cancel": slot<FromLine, Text>({
      props: fromComposer,
      selects: ofComposer,
      role: "button",
      focus: "native",
      press: ({ api }) => api.comments?.cancelComment(),
      state: (state) => ({ text: state.t("cancel") }),
      attrs: () => buttonAttrs("ghost"),
    }),
    "composer-submit": slot<FromLine, Text>({
      props: fromComposer,
      selects: ofComposer,
      role: "button",
      focus: "native",
      press: ({ api }, event) => api.comments?.submitComment(event),
      state: (state) => ({
        text: state.t(
          state.composer?.working
            ? "sending"
            : state.composer?.editing
              ? "save"
              : state.composer?.thread
                ? "reply"
                : "comment",
        ),
      }),
      attrs: (state) => ({
        ...buttonAttrs("primary", !state.composer || state.composer.empty || state.composer.working),
        "aria-keyshortcuts": "Control+Enter Meta+Enter",
      }),
    }),
  }),
  agent: {
    actions: ["keep", "undo", "open", "expandAll", "copy", "comment", "reply", "resolve", "reopen"],
    items: (api: DiffApi) => [
      ...api.getPaths().map((path) => ({ value: path, label: path })),
      ...(api.comments?.items() ?? []),
    ],
    closed: true,
  },
});

/** An element's top in the page's layout, before anything scrolls or transforms it. */
function pageTop(el: HTMLElement) {
  let top = 0;
  for (let node: Element | null = el; node instanceof HTMLElement; node = node.offsetParent)
    top += node.offsetTop;
  return top;
}

function countsOf(added: number, removed: number, name: string): Counts {
  return {
    added: added > 0 ? `+${added.toLocaleString("en-US")}` : "",
    removed: removed > 0 ? `\u2212${removed.toLocaleString("en-US")}` : "",
    name,
  };
}

function targetOf(path: string | undefined, change: number | undefined): DiffTarget {
  return {
    ...(path !== undefined && { path }),
    ...(path !== undefined && change !== undefined && { change }),
  };
}
