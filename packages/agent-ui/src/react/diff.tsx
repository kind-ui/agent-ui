"use client";

import { codeSpans, type DiffLineView, type DiffPiece, diffPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import { type ComponentProps, Fragment, lazy, memo, Suspense } from "react";
import { useMessages } from "./internal/messages.js";

const parts = createParts(diffPrimitive, {
  root: "div",
  summary: "div",
  "summary-title": "div",
  "summary-counts": "span",
  "summary-mark": "span",
  "summary-progress": "div",
  "summary-outcome": "div",
  "summary-actions": "div",
  "undo-all": "button",
  "keep-all": "button",
  "undo-all-question": "span",
  "undo-all-cancel": "button",
  "undo-all-confirm": "button",
  "summary-error": "div",
  tools: "div",
  "split-toggle": "button",
  "wrap-toggle": "button",
  "whitespace-toggle": "button",
  list: "div",
  file: "div",
  "file-trigger": "button",
  "file-header-actions": "div",
  "file-comment": "button",
  "file-path": "span",
  "file-old-path": "span",
  "file-status": "span",
  "file-counts": "span",
  "file-mark": "span",
  "file-actions": "div",
  "file-undo": "button",
  "file-keep": "button",
  "file-outcome": "span",
  "file-error": "span",
  "file-content": "div",
  "file-note": "div",
  viewport: "div",
  table: "div",
  head: "div",
  column: "span",
  change: "div",
  "change-title": "div",
  "change-undo": "button",
  "change-keep": "button",
  "change-outcome": "span",
  "change-error": "span",
  pair: "div",
  line: "div",
  "old-number": "span",
  "new-number": "span",
  sign: "span",
  code: "span",
  collapsed: "button",
  "collapsed-text": "span",
  "line-comment": "button",
  thread: "div",
  "thread-cell": "div",
  "thread-toggle": "button",
  "thread-comments": "ul",
  comment: "li",
  "comment-edit": "button",
  "comment-delete": "button",
  "thread-reply": "button",
  "thread-resolve": "button",
  composer: "div",
  "composer-cell": "div",
  "composer-cancel": "button",
  "composer-submit": "button",
});

// Loaded with the first composer, so a Diff without comments carries none of it.
const KindTextarea = lazy(() =>
  import("./internal/textarea.js").then(({ KindTextarea }) => ({ default: KindTextarea })),
);
const CommentMarkdown = lazy(() => import("./markdown.js").then(({ Markdown }) => ({ default: Markdown })));

// Text with its backticks as `code`.
const withCode = (text: string) =>
  codeSpans(text).map((piece, index) =>
    // biome-ignore lint/suspicious/noArrayIndexKey: the pieces never move.
    index % 2 ? <code key={index}>{piece}</code> : <Fragment key={index}>{piece}</Fragment>,
  );

export type DiffProps = ComponentProps<typeof parts.Root>;

/**
 * One file's changes, or a run's: a summary with Keep all and Undo all, then each file's row with its own Keep and
 * Undo, opening to its lines. Any `children` replace the default parts.
 */
export function Diff({ children, messages, ...props }: DiffProps) {
  const provided = useMessages();
  return (
    <parts.Root {...props} messages={messages ?? provided}>
      {children !== undefined ? children : DEFAULT_PARTS}
    </parts.Root>
  );
}
export const DiffCommentEdit = parts.CommentEdit;
export const DiffCommentDelete = parts.CommentDelete;

export type DiffSummaryProps = ComponentProps<typeof parts.Summary>;

/** The title, counts, progress and Keep all and Undo all, above several files, unless you pass children. */
export function DiffSummary({ children = SUMMARY_PARTS, ...props }: DiffSummaryProps) {
  return <parts.Summary {...props}>{children}</parts.Summary>;
}

export type DiffToolsProps = ComponentProps<typeof parts.Tools>;

/** How the lines show: split or unified, wrapped, whitespace ignored. */
export function DiffTools({ children = TOOLS, ...props }: DiffToolsProps) {
  return <parts.Tools {...props}>{children}</parts.Tools>;
}
/** Shows the old file beside the new one. Absent where there's no room for both. */
export const DiffSplitToggle = parts.SplitToggle;
/** Wraps long lines. Absent in the split layout, which always wraps. */
export const DiffWrapToggle = parts.WrapToggle;
/** Shows lines that changed only in spacing as unchanged. */
export const DiffWhitespaceToggle = parts.WhitespaceToggle;
/** The running mark while a patch streams. */
export const DiffSummaryMark = parts.SummaryMark;
/** Holds Undo all and Keep all, or Undo all's question. */
export const DiffSummaryActions = parts.SummaryActions;
/** Holds a file's Keep, Undo, outcome and error, at one width. */
export const DiffFileActions = parts.FileActions;
/** The running mark in place of a file's counts while its patch streams. */
export const DiffFileMark = parts.FileMark;
/** A file's lines, opened by its row. */
export const DiffFileContent = parts.FileContent;
/** Scrolls a file's lines. Holds a `DiffTable`. */
export const DiffViewport = parts.Viewport;
/** The screen-reader column headers. */
export const DiffHead = parts.Head;

export type DiffSummaryTitleProps = ComponentProps<typeof parts.SummaryTitle>;
const DEFAULT_DIFF_SUMMARY_TITLE_CHILDREN: DiffSummaryTitleProps["children"] = ({ text }) => text;

/** "4 files changed", "Editing 2 files" or "All changes reviewed", unless you pass children. */
export function DiffSummaryTitle({
  children = DEFAULT_DIFF_SUMMARY_TITLE_CHILDREN,
  ...props
}: DiffSummaryTitleProps) {
  return <parts.SummaryTitle {...props}>{children}</parts.SummaryTitle>;
}

const counts = ({ added, removed, name }: { added: string; removed: string; name: string }) => (
  <>
    <span aria-hidden="true">
      {added && <span data-diff-added="">{added}</span>}
      {added && removed && " "}
      {removed && <span data-diff-removed="">{removed}</span>}
    </span>
    <span data-diff-hidden="">{name}</span>
  </>
);

export type DiffSummaryCountsProps = ComponentProps<typeof parts.SummaryCounts>;

/** "+120 −8", read as "120 additions, 8 deletions", unless you pass children. */
export function DiffSummaryCounts({ children = counts, ...props }: DiffSummaryCountsProps) {
  return <parts.SummaryCounts {...props}>{children}</parts.SummaryCounts>;
}

export type DiffSummaryProgressProps = ComponentProps<typeof parts.SummaryProgress>;
const DEFAULT_DIFF_SUMMARY_PROGRESS_CHILDREN: DiffSummaryProgressProps["children"] = ({ text }) => text;

/** "2 of 4 reviewed", then "3 kept, 1 undone", unless you pass children. */
export function DiffSummaryProgress({
  children = DEFAULT_DIFF_SUMMARY_PROGRESS_CHILDREN,
  ...props
}: DiffSummaryProgressProps) {
  return <parts.SummaryProgress {...props}>{children}</parts.SummaryProgress>;
}

export type DiffSummaryOutcomeProps = ComponentProps<typeof parts.SummaryOutcome>;
const DEFAULT_DIFF_SUMMARY_OUTCOME_CHILDREN: DiffSummaryOutcomeProps["children"] = ({ text }) => text;

/** "3 kept, 1 undone" once every change is reviewed, unless you pass children. */
export function DiffSummaryOutcome({
  children = DEFAULT_DIFF_SUMMARY_OUTCOME_CHILDREN,
  ...props
}: DiffSummaryOutcomeProps) {
  return <parts.SummaryOutcome {...props}>{children}</parts.SummaryOutcome>;
}

export type DiffUndoAllProps = ComponentProps<typeof parts.UndoAll>;
const DEFAULT_DIFF_UNDO_ALL_CHILDREN: DiffUndoAllProps["children"] = ({ text }) => text;

/** Asks before undoing every undecided file. "Undo all", unless you pass children. */
export function DiffUndoAll({ children = DEFAULT_DIFF_UNDO_ALL_CHILDREN, ...props }: DiffUndoAllProps) {
  return <parts.UndoAll {...props}>{children}</parts.UndoAll>;
}

export type DiffKeepAllProps = ComponentProps<typeof parts.KeepAll>;
const DEFAULT_DIFF_KEEP_ALL_CHILDREN: DiffKeepAllProps["children"] = ({ text }) => (
  <>
    {PENDING}
    {text}
  </>
);

/** "Keep all", unless you pass children. */
export function DiffKeepAll({ children = DEFAULT_DIFF_KEEP_ALL_CHILDREN, ...props }: DiffKeepAllProps) {
  return <parts.KeepAll {...props}>{children}</parts.KeepAll>;
}

export type DiffUndoAllQuestionProps = ComponentProps<typeof parts.UndoAllQuestion>;
const DEFAULT_DIFF_UNDO_ALL_QUESTION_CHILDREN: DiffUndoAllQuestionProps["children"] = ({ text, warning }) => (
  <>
    {text} <span data-diff-warning="">{warning}</span>
  </>
);

/** "Undo all 4 files? This can't be undone.", unless you pass children. */
export function DiffUndoAllQuestion({
  children = DEFAULT_DIFF_UNDO_ALL_QUESTION_CHILDREN,
  ...props
}: DiffUndoAllQuestionProps) {
  return <parts.UndoAllQuestion {...props}>{children}</parts.UndoAllQuestion>;
}

export type DiffUndoAllCancelProps = ComponentProps<typeof parts.UndoAllCancel>;
const DEFAULT_DIFF_UNDO_ALL_CANCEL_CHILDREN: DiffUndoAllCancelProps["children"] = ({ text }) => text;

/** "Cancel", unless you pass children. */
export function DiffUndoAllCancel({
  children = DEFAULT_DIFF_UNDO_ALL_CANCEL_CHILDREN,
  ...props
}: DiffUndoAllCancelProps) {
  return <parts.UndoAllCancel {...props}>{children}</parts.UndoAllCancel>;
}

export type DiffUndoAllConfirmProps = ComponentProps<typeof parts.UndoAllConfirm>;
const DEFAULT_DIFF_UNDO_ALL_CONFIRM_CHILDREN: DiffUndoAllConfirmProps["children"] = ({ text }) => (
  <>
    {PENDING}
    {text}
  </>
);

/** Undoes every undecided file. "Undo all", unless you pass children. */
export function DiffUndoAllConfirm({
  children = DEFAULT_DIFF_UNDO_ALL_CONFIRM_CHILDREN,
  ...props
}: DiffUndoAllConfirmProps) {
  return <parts.UndoAllConfirm {...props}>{children}</parts.UndoAllConfirm>;
}

export type DiffSummaryErrorProps = ComponentProps<typeof parts.SummaryError>;
const DEFAULT_DIFF_SUMMARY_ERROR_CHILDREN: DiffSummaryErrorProps["children"] = ({ text }) => text;

/** "Couldn't undo all changes", unless you pass children. */
export function DiffSummaryError({
  children = DEFAULT_DIFF_SUMMARY_ERROR_CHILDREN,
  ...props
}: DiffSummaryErrorProps) {
  return <parts.SummaryError {...props}>{children}</parts.SummaryError>;
}

export type DiffListProps = ComponentProps<typeof parts.List>;
const DEFAULT_DIFF_LIST_CHILDREN: DiffListProps["children"] = ({ paths }) =>
  paths.map((path) => <DiffFile key={path} value={path} />);

/** A `DiffFile` for each file, unless you pass children. */
export function DiffList({ children = DEFAULT_DIFF_LIST_CHILDREN, ...props }: DiffListProps) {
  return <parts.List {...props}>{children}</parts.List>;
}

export type DiffFileProps = ComponentProps<typeof parts.File>;

/**
 * The file whose path is `value`: its row and its lines, unless you pass children. Memoized, so a file that didn't
 * change isn't rendered again when another streams.
 */
export const DiffFile = memo(function DiffFile({ children = fileParts, ...props }: DiffFileProps) {
  return <parts.File {...props}>{children}</parts.File>;
});

/** Opens and closes the file's lines. Holds its path, status and counts. */
export const DiffFileTrigger = parts.FileTrigger;
export const DiffFileHeaderActions = parts.FileHeaderActions;
export const DiffFileComment = parts.FileComment;

export type DiffFilePathProps = ComponentProps<typeof parts.FilePath>;
const DEFAULT_DIFF_FILE_PATH_CHILDREN: DiffFilePathProps["children"] = ({ text }) => <bdi>{text}</bdi>;

/** The path, cut at its start when it's long so the file name stays, unless you pass children. */
export function DiffFilePath({ children = DEFAULT_DIFF_FILE_PATH_CHILDREN, ...props }: DiffFilePathProps) {
  return <parts.FilePath {...props}>{children}</parts.FilePath>;
}

export type DiffFileOldPathProps = ComponentProps<typeof parts.FileOldPath>;
const DEFAULT_DIFF_FILE_OLD_PATH_CHILDREN: DiffFileOldPathProps["children"] = ({ text }) => <bdi>{text}</bdi>;

/** "from old/path.ts" for a rename, unless you pass children. */
export function DiffFileOldPath({
  children = DEFAULT_DIFF_FILE_OLD_PATH_CHILDREN,
  ...props
}: DiffFileOldPathProps) {
  return <parts.FileOldPath {...props}>{children}</parts.FileOldPath>;
}

export type DiffFileStatusProps = ComponentProps<typeof parts.FileStatus>;
const DEFAULT_DIFF_FILE_STATUS_CHILDREN: DiffFileStatusProps["children"] = ({ text }) => text;

/** "Added", "Deleted" or "Renamed", unless you pass children. Absent for a modified file. */
export function DiffFileStatus({
  children = DEFAULT_DIFF_FILE_STATUS_CHILDREN,
  ...props
}: DiffFileStatusProps) {
  return <parts.FileStatus {...props}>{children}</parts.FileStatus>;
}

export type DiffFileCountsProps = ComponentProps<typeof parts.FileCounts>;

/** "+4 −2", read as "4 additions, 2 deletions", unless you pass children. */
export function DiffFileCounts({ children = counts, ...props }: DiffFileCountsProps) {
  return <parts.FileCounts {...props}>{children}</parts.FileCounts>;
}

export type DiffFileUndoProps = ComponentProps<typeof parts.FileUndo>;
const DEFAULT_DIFF_FILE_UNDO_CHILDREN: DiffFileUndoProps["children"] = ({ text }) => text;

/** "Undo", named with the path, unless you pass children. */
export function DiffFileUndo({ children = DEFAULT_DIFF_FILE_UNDO_CHILDREN, ...props }: DiffFileUndoProps) {
  return <parts.FileUndo {...props}>{children}</parts.FileUndo>;
}

export type DiffFileKeepProps = ComponentProps<typeof parts.FileKeep>;
const DEFAULT_DIFF_FILE_KEEP_CHILDREN: DiffFileKeepProps["children"] = ({ text }) => text;

/** "Keep", named with the path, unless you pass children. */
export function DiffFileKeep({ children = DEFAULT_DIFF_FILE_KEEP_CHILDREN, ...props }: DiffFileKeepProps) {
  return <parts.FileKeep {...props}>{children}</parts.FileKeep>;
}

const RUNNING = <span data-status-mark="" data-status="running" aria-hidden="true" />;
const PENDING = (
  <span data-kind-pending-mark="" data-status-mark="" data-status="running" aria-hidden="true" />
);

const outcome = ({ text, working }: { text: string; working: boolean }) => (
  <>
    {working && RUNNING}
    {text}
  </>
);

export type DiffFileOutcomeProps = ComponentProps<typeof parts.FileOutcome>;

/** "Kept", "Undone", "Keeping…" or "Undoing…" in the buttons' place, unless you pass children. */
export function DiffFileOutcome({ children = outcome, ...props }: DiffFileOutcomeProps) {
  return <parts.FileOutcome {...props}>{children}</parts.FileOutcome>;
}

export type DiffFileErrorProps = ComponentProps<typeof parts.FileError>;
const DEFAULT_DIFF_FILE_ERROR_CHILDREN: DiffFileErrorProps["children"] = ({ text }) => withCode(text);

/** "Couldn't undo `auth.ts`", unless you pass children. */
export function DiffFileError({ children = DEFAULT_DIFF_FILE_ERROR_CHILDREN, ...props }: DiffFileErrorProps) {
  return <parts.FileError {...props}>{children}</parts.FileError>;
}

export type DiffFileNoteProps = ComponentProps<typeof parts.FileNote>;
const DEFAULT_DIFF_FILE_NOTE_CHILDREN: DiffFileNoteProps["children"] = ({ text }) => text;

/** "Binary file, not shown" or "Renamed, no changes" in place of lines, unless you pass children. */
export function DiffFileNote({ children = DEFAULT_DIFF_FILE_NOTE_CHILDREN, ...props }: DiffFileNoteProps) {
  return <parts.FileNote {...props}>{children}</parts.FileNote>;
}

export type DiffColumnProps = ComponentProps<typeof parts.Column>;
const DEFAULT_DIFF_COLUMN_CHILDREN: DiffColumnProps["children"] = ({ text }) => text;

/** A column's name for screen readers, unless you pass children. */
export function DiffColumn({ children = DEFAULT_DIFF_COLUMN_CHILDREN, ...props }: DiffColumnProps) {
  return <parts.Column {...props}>{children}</parts.Column>;
}

export type DiffTableProps = ComponentProps<typeof parts.Table>;
const DEFAULT_DIFF_TABLE_CHILDREN: DiffTableProps["children"] = ({ rows, columns }) => (
  <>
    <DiffHead>
      {columns.map(({ key }) => (
        <DiffColumn key={key} value={key} />
      ))}
    </DiffHead>
    {rows.map((row) =>
      row.kind === "change" ? (
        <DiffChange key={row.key} value={row.key} />
      ) : row.kind === "thread" ? (
        <DiffThread key={row.key} value={row.key} />
      ) : row.kind === "composer" ? (
        <DiffComposer key={row.key} value={row.key} />
      ) : row.kind === "pair" ? (
        <DiffPair key={row.key} value={row.key} />
      ) : (
        <DiffLine key={row.key} value={row.key} />
      ),
    )}
  </>
);

/**
 * The column headers, then a `DiffChange`, `DiffLine`, `DiffPair`, `DiffThread` or `DiffComposer` for each row,
 * unless you pass children.
 */
export function DiffTable({ children = DEFAULT_DIFF_TABLE_CHILDREN, ...props }: DiffTableProps) {
  return <parts.Table {...props}>{children}</parts.Table>;
}

export type DiffChangeProps = ComponentProps<typeof parts.Change>;

/** A change's header row, "Change 1 of 2 · line 19" with its Keep and Undo, unless you pass children. Memoized. */
export const DiffChange = memo(function DiffChange({ children = CHANGE_PARTS, ...props }: DiffChangeProps) {
  return <parts.Change {...props}>{children}</parts.Change>;
});

export type DiffChangeTitleProps = ComponentProps<typeof parts.ChangeTitle>;
const DEFAULT_DIFF_CHANGE_TITLE_CHILDREN: DiffChangeTitleProps["children"] = ({ text }) => (
  <>
    <span data-diff-change-text="">{text}</span>
    <DiffChangeError />
    <DiffChangeUndo />
    <DiffChangeKeep />
    <DiffChangeOutcome />
  </>
);

/** The change's words, then its error, Undo, Keep and outcome, unless you pass children. */
export function DiffChangeTitle({
  children = DEFAULT_DIFF_CHANGE_TITLE_CHILDREN,
  ...props
}: DiffChangeTitleProps) {
  return <parts.ChangeTitle {...props}>{children}</parts.ChangeTitle>;
}

export type DiffChangeUndoProps = ComponentProps<typeof parts.ChangeUndo>;
const DEFAULT_DIFF_CHANGE_UNDO_CHILDREN: DiffChangeUndoProps["children"] = ({ text }) => text;

export function DiffChangeUndo({
  children = DEFAULT_DIFF_CHANGE_UNDO_CHILDREN,
  ...props
}: DiffChangeUndoProps) {
  return <parts.ChangeUndo {...props}>{children}</parts.ChangeUndo>;
}

export type DiffChangeKeepProps = ComponentProps<typeof parts.ChangeKeep>;
const DEFAULT_DIFF_CHANGE_KEEP_CHILDREN: DiffChangeKeepProps["children"] = ({ text }) => text;

export function DiffChangeKeep({
  children = DEFAULT_DIFF_CHANGE_KEEP_CHILDREN,
  ...props
}: DiffChangeKeepProps) {
  return <parts.ChangeKeep {...props}>{children}</parts.ChangeKeep>;
}

export type DiffChangeOutcomeProps = ComponentProps<typeof parts.ChangeOutcome>;

export function DiffChangeOutcome({ children = outcome, ...props }: DiffChangeOutcomeProps) {
  return <parts.ChangeOutcome {...props}>{children}</parts.ChangeOutcome>;
}

export type DiffChangeErrorProps = ComponentProps<typeof parts.ChangeError>;
const DEFAULT_DIFF_CHANGE_ERROR_CHILDREN: DiffChangeErrorProps["children"] = ({ text }) => text;

export function DiffChangeError({
  children = DEFAULT_DIFF_CHANGE_ERROR_CHILDREN,
  ...props
}: DiffChangeErrorProps) {
  return <parts.ChangeError {...props}>{children}</parts.ChangeError>;
}

export type DiffPairProps = ComponentProps<typeof parts.Pair>;
const DEFAULT_DIFF_PAIR_CHILDREN: DiffPairProps["children"] = ({ old, new: next }) => (
  <>
    <DiffLine value={old} />
    <DiffLine value={next} />
  </>
);

/** In the split layout, an old line beside the new one, unless you pass children. Memoized. */
export const DiffPair = memo(function DiffPair({
  children = DEFAULT_DIFF_PAIR_CHILDREN,
  ...props
}: DiffPairProps) {
  return <parts.Pair {...props}>{children}</parts.Pair>;
});

export type DiffLineProps = ComponentProps<typeof parts.Line>;

/** A line: its numbers, its sign and its code, unless you pass children. Memoized. */
export const DiffLine = memo(function DiffLine({ children = cells, ...props }: DiffLineProps) {
  return <parts.Line {...props}>{children}</parts.Line>;
});

/** The line's number in the old file, drawn from `data-line`, so a copy holds only code. */
export const DiffOldNumber = parts.OldNumber;
/** The line's number in the new file, drawn from `data-line`. */
export const DiffNewNumber = parts.NewNumber;
/** `+` or `−`, drawn from `data-sign`. */
export const DiffSign = parts.Sign;

const Piece = ({ piece }: { piece: DiffPiece }) => (
  <span
    style={piece.color ? { color: piece.color } : undefined}
    data-diff-changed={piece.changed ? "" : undefined}
    data-italic={piece.fontStyle === "italic" ? "" : undefined}
    data-bold={piece.fontStyle === "bold" ? "" : undefined}
  >
    {piece.text}
  </span>
);

const code = (line: DiffLineView | undefined) => {
  if (!line) return null;
  if (line.kind === "collapsed") {
    return (
      <>
        <DiffCollapsed />
        <DiffCollapsedText />
      </>
    );
  }
  const pieces = line.pieces.map((piece, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: a line's pieces are drawn again as a whole.
    <Piece key={index} piece={piece} />
  ));
  const Tag = line.kind === "add" ? "ins" : line.kind === "remove" ? "del" : Fragment;
  return (
    <>
      {line.comment && LINE_COMMENT}
      {line.prefix && <span data-diff-hidden="">{line.prefix} </span>}
      <Tag>{pieces}</Tag>
    </>
  );
};

export type DiffCodeProps = ComponentProps<typeof parts.Code>;
const DEFAULT_DIFF_CODE_CHILDREN: DiffCodeProps["children"] = ({ line }) => code(line);

/**
 * The line's `DiffLineComment` and code, in `ins` or `del` with its changed words marked and hidden words for screen
 * readers, or a collapsed run's `DiffCollapsed` and `DiffCollapsedText`, unless you pass children.
 */
export function DiffCode({ children = DEFAULT_DIFF_CODE_CHILDREN, ...props }: DiffCodeProps) {
  return <parts.Code {...props}>{children}</parts.Code>;
}

export type DiffCollapsedProps = ComponentProps<typeof parts.Collapsed>;
const DEFAULT_DIFF_COLLAPSED_CHILDREN: DiffCollapsedProps["children"] = ({ text }) => text;

/** "Show 12 lines", unless you pass children. Its name says where they are. */
export function DiffCollapsed({ children = DEFAULT_DIFF_COLLAPSED_CHILDREN, ...props }: DiffCollapsedProps) {
  return <parts.Collapsed {...props}>{children}</parts.Collapsed>;
}

export type DiffCollapsedTextProps = ComponentProps<typeof parts.CollapsedText>;
const DEFAULT_DIFF_COLLAPSED_TEXT_CHILDREN: DiffCollapsedTextProps["children"] = ({ text }) => text;

/** The collapsed lines, hidden until find in page matches one, unless you pass children. */
export function DiffCollapsedText({
  children = DEFAULT_DIFF_COLLAPSED_TEXT_CHILDREN,
  ...props
}: DiffCollapsedTextProps) {
  return <parts.CollapsedText {...props}>{children}</parts.CollapsedText>;
}

/** Opens the composer on its line, or with Shift on the lines from the one before. Present while `onComment` is set. */
export const DiffLineComment = parts.LineComment;

export type DiffThreadProps = ComponentProps<typeof parts.Thread>;

/** A comment thread's row, under the line it's on, unless you pass children. Memoized. */
export const DiffThread = memo(function DiffThread({ children = THREAD_PARTS, ...props }: DiffThreadProps) {
  return <parts.Thread {...props}>{children}</parts.Thread>;
});

export type DiffThreadCellProps = ComponentProps<typeof parts.ThreadCell>;
const DEFAULT_DIFF_THREAD_CELL_CHILDREN: DiffThreadCellProps["children"] = ({ thread }) => (
  <>
    <DiffThreadToggle />
    <DiffThreadComments />
    {thread?.error && <span data-diff-error="">{thread.error}</span>}
    <span data-diff-thread-actions="">
      <DiffThreadReply />
      <DiffThreadResolve />
    </span>
  </>
);

/** The thread's title, comments, error, Reply and Resolve, unless you pass children. */
export function DiffThreadCell({
  children = DEFAULT_DIFF_THREAD_CELL_CHILDREN,
  ...props
}: DiffThreadCellProps) {
  return <parts.ThreadCell {...props}>{children}</parts.ThreadCell>;
}

export type DiffThreadToggleProps = ComponentProps<typeof parts.ThreadToggle>;
const DEFAULT_DIFF_THREAD_TOGGLE_CHILDREN: DiffThreadToggleProps["children"] = ({ title, status, count }) => (
  <>
    <span data-diff-thread-title="">{title}</span>
    {status && <span data-diff-thread-status="">{status}</span>}
    <span data-diff-thread-count="">{count}</span>
  </>
);

/** "Line 12", its status and "2 comments", which opens and folds the thread, unless you pass children. */
export function DiffThreadToggle({
  children = DEFAULT_DIFF_THREAD_TOGGLE_CHILDREN,
  ...props
}: DiffThreadToggleProps) {
  return <parts.ThreadToggle {...props}>{children}</parts.ThreadToggle>;
}

export type DiffThreadCommentsProps = ComponentProps<typeof parts.ThreadComments>;
const DEFAULT_DIFF_THREAD_COMMENTS_CHILDREN: DiffThreadCommentsProps["children"] = ({ comments }) =>
  comments.map((key) => <DiffComment key={key} value={key} />);

/** A `DiffComment` for each comment, while the thread is open, unless you pass children. */
export function DiffThreadComments({
  children = DEFAULT_DIFF_THREAD_COMMENTS_CHILDREN,
  ...props
}: DiffThreadCommentsProps) {
  return <parts.ThreadComments {...props}>{children}</parts.ThreadComments>;
}

export type DiffCommentProps = ComponentProps<typeof parts.Comment>;
const DEFAULT_DIFF_COMMENT_CHILDREN: DiffCommentProps["children"] = ({
  author,
  body,
  canEdit,
  canDelete,
  error,
}) => (
  <>
    {author && <span data-diff-comment-author="">{author}</span>}
    <div data-diff-comment-body="">
      <Suspense fallback={body}>
        <CommentMarkdown source={body} />
      </Suspense>
    </div>
    {(canEdit || canDelete) && (
      <div data-diff-comment-actions="">
        <DiffCommentEdit>{({ text }) => text}</DiffCommentEdit>
        <DiffCommentDelete>{({ text }) => text}</DiffCommentDelete>
      </div>
    )}
    {error && <span data-diff-error="">{error}</span>}
  </>
);

/** Its author's name and its text, unless you pass children. */
export function DiffComment({ children = DEFAULT_DIFF_COMMENT_CHILDREN, ...props }: DiffCommentProps) {
  return <parts.Comment {...props}>{children}</parts.Comment>;
}

export type DiffThreadReplyProps = ComponentProps<typeof parts.ThreadReply>;
const DEFAULT_DIFF_THREAD_REPLY_CHILDREN: DiffThreadReplyProps["children"] = ({ text }) => text;

/** "Reply", unless you pass children. */
export function DiffThreadReply({
  children = DEFAULT_DIFF_THREAD_REPLY_CHILDREN,
  ...props
}: DiffThreadReplyProps) {
  return <parts.ThreadReply {...props}>{children}</parts.ThreadReply>;
}

export type DiffThreadResolveProps = ComponentProps<typeof parts.ThreadResolve>;
const DEFAULT_DIFF_THREAD_RESOLVE_CHILDREN: DiffThreadResolveProps["children"] = ({ text }) => text;

/** "Resolve" or "Reopen", unless you pass children. Present while `onResolve` is set. */
export function DiffThreadResolve({
  children = DEFAULT_DIFF_THREAD_RESOLVE_CHILDREN,
  ...props
}: DiffThreadResolveProps) {
  return <parts.ThreadResolve {...props}>{children}</parts.ThreadResolve>;
}

export type DiffComposerProps = ComponentProps<typeof parts.Composer>;

/** The row a comment or reply is written in, unless you pass children. */
export function DiffComposer({ children = COMPOSER_PARTS, ...props }: DiffComposerProps) {
  return <parts.Composer {...props}>{children}</parts.Composer>;
}

export type DiffComposerCellProps = ComponentProps<typeof parts.ComposerCell>;
const DEFAULT_DIFF_COMPOSER_CELL_CHILDREN: DiffComposerCellProps["children"] = ({ composer, input }) => (
  <>
    {input && (
      <Suspense fallback={<span data-diff-composer-fallback="" />}>
        <KindTextarea
          controller={input.controller}
          defaultValue={input.defaultValue}
          readOnly={input.readOnly}
          aria-label={input.label}
          placeholder={input.placeholder}
          rows={3}
        />
      </Suspense>
    )}
    {composer?.error && <span data-diff-error="">{composer.error}</span>}
    <span data-diff-composer-actions="">
      <DiffComposerCancel />
      <DiffComposerSubmit />
    </span>
  </>
);

/** The text box, its error, Cancel and Comment, unless you pass children. Mod+Enter sends, Escape closes. */
export function DiffComposerCell({
  children = DEFAULT_DIFF_COMPOSER_CELL_CHILDREN,
  ...props
}: DiffComposerCellProps) {
  return <parts.ComposerCell {...props}>{children}</parts.ComposerCell>;
}

export type DiffComposerCancelProps = ComponentProps<typeof parts.ComposerCancel>;
const DEFAULT_DIFF_COMPOSER_CANCEL_CHILDREN: DiffComposerCancelProps["children"] = ({ text }) => text;

/** "Cancel", which closes the composer and drops what's written, unless you pass children. */
export function DiffComposerCancel({
  children = DEFAULT_DIFF_COMPOSER_CANCEL_CHILDREN,
  ...props
}: DiffComposerCancelProps) {
  return <parts.ComposerCancel {...props}>{children}</parts.ComposerCancel>;
}

export type DiffComposerSubmitProps = ComponentProps<typeof parts.ComposerSubmit>;
const DEFAULT_DIFF_COMPOSER_SUBMIT_CHILDREN: DiffComposerSubmitProps["children"] = ({ text }) => text;

/** "Comment", "Reply" or "Sending…", unless you pass children. */
export function DiffComposerSubmit({
  children = DEFAULT_DIFF_COMPOSER_SUBMIT_CHILDREN,
  ...props
}: DiffComposerSubmitProps) {
  return <parts.ComposerSubmit {...props}>{children}</parts.ComposerSubmit>;
}

// Shared, so an update doesn't render the default parts' wrappers again.

const LINE_COMMENT = <DiffLineComment />;
const THREAD_PARTS = <DiffThreadCell />;
const COMPOSER_PARTS = <DiffComposerCell />;

const LINE_CELLS = (
  <>
    <DiffOldNumber />
    <DiffNewNumber />
    <DiffSign />
    <DiffCode />
  </>
);

// A side of a pair shows its own number, and draws its sign in its code.
const OLD_CELLS = (
  <>
    <DiffOldNumber />
    <DiffCode />
  </>
);
const NEW_CELLS = (
  <>
    <DiffNewNumber />
    <DiffCode />
  </>
);
const cells = ({ side }: { side: DiffLineView["side"] }) =>
  side === "old" ? OLD_CELLS : side === "new" ? NEW_CELLS : LINE_CELLS;

const TOOLS = (
  <>
    <DiffSplitToggle />
    <DiffWrapToggle />
    <DiffWhitespaceToggle />
  </>
);

const CHANGE_PARTS = <DiffChangeTitle />;

const FILE_ROW = (
  <>
    <DiffFileTrigger>
      <span data-diff-name="">
        <DiffFilePath />
        <DiffFileOldPath />
      </span>
      <DiffFileStatus />
      <DiffFileCounts />
      <DiffFileMark />
    </DiffFileTrigger>
  </>
);
const FILE_BODY = (
  <>
    <DiffFileActions>
      <DiffFileError />
      <DiffFileUndo />
      <DiffFileKeep />
      <DiffFileOutcome />
    </DiffFileActions>
    <DiffFileContent>
      <DiffFileNote />
      <DiffViewport>
        <DiffTable />
      </DiffViewport>
    </DiffFileContent>
  </>
);
// A single file has no summary above it to hold the tools.
const fileParts = ({ single, canComment }: { single: boolean; canComment: boolean }) => (
  <>
    {FILE_ROW}
    {canComment && FILE_COMMENT}
    {single && <DiffTools />}
    {FILE_BODY}
  </>
);

const FILE_COMMENT = (
  <DiffFileHeaderActions>
    <DiffFileComment>{({ text }) => text}</DiffFileComment>
  </DiffFileHeaderActions>
);

const SUMMARY_PARTS = (
  <>
    <div data-diff-heading="">
      <DiffSummaryTitle />
      <DiffSummaryCounts />
      <DiffSummaryProgress />
      <DiffSummaryOutcome />
    </div>
    <DiffSummaryMark />
    <DiffTools />
    <DiffSummaryActions>
      <DiffUndoAllQuestion />
      <DiffUndoAll />
      <DiffKeepAll />
      <DiffUndoAllCancel />
      <DiffUndoAllConfirm />
    </DiffSummaryActions>
    <DiffSummaryError />
  </>
);

const DEFAULT_PARTS = (
  <>
    <DiffSummary />
    <DiffList />
  </>
);
