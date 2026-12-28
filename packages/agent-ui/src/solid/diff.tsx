import { codeSpans, type DiffLineView, type DiffPiece, diffPrimitive } from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { For, Loading, lazy, Match, omit, Show, Switch } from "solid-js";
import { withMessages } from "./internal/messages.js";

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
const KindTextarea = lazy(() => import("./internal/textarea.js"), { export: "KindTextarea" });
const CommentMarkdown = lazy(() => import("./markdown.js"), { export: "Markdown" });

// Text with its backticks as `code`.
const withCode = (text: string) =>
  codeSpans(text).map((piece, index) => (index % 2 ? <code>{piece}</code> : piece));

const Root = withMessages(parts.Root);

export type DiffProps = ComponentProps<typeof parts.Root>;

/**
 * One file's changes, or a run's: a summary with Keep all and Undo all, then each file's row with its own Keep and
 * Undo, opening to its lines. Any `children` replace the default parts.
 */
export function Diff(props: DiffProps) {
  return <Root {...omit(props, "children")}>{props.children ?? <DefaultParts />}</Root>;
}

export type DiffSummaryProps = ComponentProps<typeof parts.Summary>;

/** The title, counts, progress and Keep all and Undo all, above several files, unless you pass children. */
export function DiffSummary(props: DiffSummaryProps) {
  return <parts.Summary {...omit(props, "children")}>{props.children ?? <SummaryParts />}</parts.Summary>;
}

export type DiffToolsProps = ComponentProps<typeof parts.Tools>;

/** How the lines show: split or unified, wrapped, whitespace ignored. */
export function DiffTools(props: DiffToolsProps) {
  return <parts.Tools {...omit(props, "children")}>{props.children ?? <Toggles />}</parts.Tools>;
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

/** "4 files changed", "Editing 2 files" or "All changes reviewed", unless you pass children. */
export function DiffSummaryTitle(props: DiffSummaryTitleProps) {
  return (
    <parts.SummaryTitle {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.SummaryTitle>
  );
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

export type DiffSummaryCountsProps = ComponentProps<typeof parts.SummaryCounts>;

/** "+120 −8", read as "120 additions, 8 deletions", unless you pass children. */
export function DiffSummaryCounts(props: DiffSummaryCountsProps) {
  return <parts.SummaryCounts {...omit(props, "children")}>{props.children ?? counts}</parts.SummaryCounts>;
}

export type DiffSummaryProgressProps = ComponentProps<typeof parts.SummaryProgress>;

/** "2 of 4 reviewed", then "3 kept, 1 undone", unless you pass children. */
export function DiffSummaryProgress(props: DiffSummaryProgressProps) {
  return (
    <parts.SummaryProgress {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.SummaryProgress>
  );
}

export type DiffSummaryOutcomeProps = ComponentProps<typeof parts.SummaryOutcome>;

/** "3 kept, 1 undone" once every change is reviewed, unless you pass children. */
export function DiffSummaryOutcome(props: DiffSummaryOutcomeProps) {
  return (
    <parts.SummaryOutcome {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.SummaryOutcome>
  );
}

export type DiffUndoAllProps = ComponentProps<typeof parts.UndoAll>;

/** Asks before undoing every undecided file. "Undo all", unless you pass children. */
export function DiffUndoAll(props: DiffUndoAllProps) {
  return (
    <parts.UndoAll {...omit(props, "children")}>{props.children ?? ((state) => state.text)}</parts.UndoAll>
  );
}

const Running = () => <span data-status-mark="" data-status="running" aria-hidden="true" />;
const Pending = () => (
  <span data-kind-pending-mark="" data-status-mark="" data-status="running" aria-hidden="true" />
);

export type DiffKeepAllProps = ComponentProps<typeof parts.KeepAll>;

/** "Keep all", unless you pass children. */
export function DiffKeepAll(props: DiffKeepAllProps) {
  return (
    <parts.KeepAll {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <Pending />
            {state.text}
          </>
        ))}
    </parts.KeepAll>
  );
}

export type DiffUndoAllQuestionProps = ComponentProps<typeof parts.UndoAllQuestion>;

/** "Undo all 4 files? This can't be undone.", unless you pass children. */
export function DiffUndoAllQuestion(props: DiffUndoAllQuestionProps) {
  return (
    <parts.UndoAllQuestion {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            {state.text} <span data-diff-warning="">{state.warning}</span>
          </>
        ))}
    </parts.UndoAllQuestion>
  );
}

export type DiffUndoAllCancelProps = ComponentProps<typeof parts.UndoAllCancel>;

/** "Cancel", unless you pass children. */
export function DiffUndoAllCancel(props: DiffUndoAllCancelProps) {
  return (
    <parts.UndoAllCancel {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.UndoAllCancel>
  );
}

export type DiffUndoAllConfirmProps = ComponentProps<typeof parts.UndoAllConfirm>;

/** Undoes every undecided file. "Undo all", unless you pass children. */
export function DiffUndoAllConfirm(props: DiffUndoAllConfirmProps) {
  return (
    <parts.UndoAllConfirm {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <Pending />
            {state.text}
          </>
        ))}
    </parts.UndoAllConfirm>
  );
}

export type DiffSummaryErrorProps = ComponentProps<typeof parts.SummaryError>;

/** "Couldn't undo all changes", unless you pass children. */
export function DiffSummaryError(props: DiffSummaryErrorProps) {
  return (
    <parts.SummaryError {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.SummaryError>
  );
}

export type DiffListProps = ComponentProps<typeof parts.List>;

/** A `DiffFile` for each file, keyed by its path, unless you pass children. */
export function DiffList(props: DiffListProps) {
  return (
    <parts.List {...omit(props, "children")}>
      {props.children ?? ((state) => <For each={state.paths}>{(path) => <DiffFile value={path} />}</For>)}
    </parts.List>
  );
}

export type DiffFileProps = ComponentProps<typeof parts.File>;

/** The file whose path is `value`: its row and its lines, unless you pass children. */
export function DiffFile(props: DiffFileProps) {
  return (
    <parts.File {...omit(props, "children")}>
      {props.children ?? ((state) => <FileParts single={state.single} canComment={state.canComment} />)}
    </parts.File>
  );
}

/** Opens and closes the file's lines. Holds its path, status and counts. */
export const DiffFileTrigger = parts.FileTrigger;
export const DiffFileHeaderActions = parts.FileHeaderActions;
export const DiffFileComment = parts.FileComment;

export type DiffFilePathProps = ComponentProps<typeof parts.FilePath>;

/** The path, cut at its start when it's long so the file name stays, unless you pass children. */
export function DiffFilePath(props: DiffFilePathProps) {
  return (
    <parts.FilePath {...omit(props, "children")}>
      {props.children ?? ((state) => <bdi>{state.text}</bdi>)}
    </parts.FilePath>
  );
}

export type DiffFileOldPathProps = ComponentProps<typeof parts.FileOldPath>;

/** "from old/path.ts" for a rename, unless you pass children. */
export function DiffFileOldPath(props: DiffFileOldPathProps) {
  return (
    <parts.FileOldPath {...omit(props, "children")}>
      {props.children ?? ((state) => <bdi>{state.text}</bdi>)}
    </parts.FileOldPath>
  );
}

export type DiffFileStatusProps = ComponentProps<typeof parts.FileStatus>;

/** "Added", "Deleted" or "Renamed", unless you pass children. Absent for a modified file. */
export function DiffFileStatus(props: DiffFileStatusProps) {
  return (
    <parts.FileStatus {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.FileStatus>
  );
}

export type DiffFileCountsProps = ComponentProps<typeof parts.FileCounts>;

/** "+4 −2", read as "4 additions, 2 deletions", unless you pass children. */
export function DiffFileCounts(props: DiffFileCountsProps) {
  return <parts.FileCounts {...omit(props, "children")}>{props.children ?? counts}</parts.FileCounts>;
}

export type DiffFileUndoProps = ComponentProps<typeof parts.FileUndo>;

/** "Undo", named with the path, unless you pass children. */
export function DiffFileUndo(props: DiffFileUndoProps) {
  return (
    <parts.FileUndo {...omit(props, "children")}>{props.children ?? ((state) => state.text)}</parts.FileUndo>
  );
}

export type DiffFileKeepProps = ComponentProps<typeof parts.FileKeep>;

/** "Keep", named with the path, unless you pass children. */
export function DiffFileKeep(props: DiffFileKeepProps) {
  return (
    <parts.FileKeep {...omit(props, "children")}>{props.children ?? ((state) => state.text)}</parts.FileKeep>
  );
}

const outcome = (state: { text: string; working: boolean }): JSX.Element => (
  <>
    <Show when={state.working}>
      <Running />
    </Show>
    {state.text}
  </>
);

export type DiffFileOutcomeProps = ComponentProps<typeof parts.FileOutcome>;

/** "Kept", "Undone", "Keeping…" or "Undoing…" in the buttons' place, unless you pass children. */
export function DiffFileOutcome(props: DiffFileOutcomeProps) {
  return <parts.FileOutcome {...omit(props, "children")}>{props.children ?? outcome}</parts.FileOutcome>;
}

export type DiffFileErrorProps = ComponentProps<typeof parts.FileError>;

/** "Couldn't undo `auth.ts`", unless you pass children. */
export function DiffFileError(props: DiffFileErrorProps) {
  return (
    <parts.FileError {...omit(props, "children")}>
      {props.children ?? ((state) => <>{withCode(state.text)}</>)}
    </parts.FileError>
  );
}

export type DiffFileNoteProps = ComponentProps<typeof parts.FileNote>;

/** "Binary file, not shown" or "Renamed, no changes" in place of lines, unless you pass children. */
export function DiffFileNote(props: DiffFileNoteProps) {
  return (
    <parts.FileNote {...omit(props, "children")}>{props.children ?? ((state) => state.text)}</parts.FileNote>
  );
}

export type DiffColumnProps = ComponentProps<typeof parts.Column>;

/** A column's name for screen readers, unless you pass children. */
export function DiffColumn(props: DiffColumnProps) {
  return (
    <parts.Column {...omit(props, "children")}>{props.children ?? ((state) => state.text)}</parts.Column>
  );
}

export type DiffTableProps = ComponentProps<typeof parts.Table>;

/**
 * The column headers, then a `DiffChange`, `DiffLine`, `DiffPair`, `DiffThread` or `DiffComposer` for each row, keyed
 * by its key, unless you pass children.
 */
export function DiffTable(props: DiffTableProps) {
  return (
    <parts.Table {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <DiffHead>
              <For each={state.columns} keyed={(column) => column.key}>
                {(column) => <DiffColumn value={column().key} />}
              </For>
            </DiffHead>
            <For each={state.rows} keyed={(row) => row.key}>
              {(row) => (
                <Switch fallback={<DiffLine value={row().key} />}>
                  <Match when={row().kind === "change"}>
                    <DiffChange value={row().key} />
                  </Match>
                  <Match when={row().kind === "pair"}>
                    <DiffPair value={row().key} />
                  </Match>
                  <Match when={row().kind === "thread"}>
                    <DiffThread value={row().key} />
                  </Match>
                  <Match when={row().kind === "composer"}>
                    <DiffComposer value={row().key} />
                  </Match>
                </Switch>
              )}
            </For>
          </>
        ))}
    </parts.Table>
  );
}

export type DiffChangeProps = ComponentProps<typeof parts.Change>;

/** A change's header row, "Change 1 of 2 · line 19" with its Keep and Undo, unless you pass children. */
export function DiffChange(props: DiffChangeProps) {
  return <parts.Change {...omit(props, "children")}>{props.children ?? <DiffChangeTitle />}</parts.Change>;
}

export type DiffChangeTitleProps = ComponentProps<typeof parts.ChangeTitle>;

/** The change's words, then its error, Undo, Keep and outcome, unless you pass children. */
export function DiffChangeTitle(props: DiffChangeTitleProps) {
  return (
    <parts.ChangeTitle {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <span data-diff-change-text="">{state.text}</span>
            <DiffChangeError />
            <DiffChangeUndo />
            <DiffChangeKeep />
            <DiffChangeOutcome />
          </>
        ))}
    </parts.ChangeTitle>
  );
}

export type DiffChangeUndoProps = ComponentProps<typeof parts.ChangeUndo>;

export function DiffChangeUndo(props: DiffChangeUndoProps) {
  return (
    <parts.ChangeUndo {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.ChangeUndo>
  );
}

export type DiffChangeKeepProps = ComponentProps<typeof parts.ChangeKeep>;

export function DiffChangeKeep(props: DiffChangeKeepProps) {
  return (
    <parts.ChangeKeep {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.ChangeKeep>
  );
}

export type DiffChangeOutcomeProps = ComponentProps<typeof parts.ChangeOutcome>;

export function DiffChangeOutcome(props: DiffChangeOutcomeProps) {
  return <parts.ChangeOutcome {...omit(props, "children")}>{props.children ?? outcome}</parts.ChangeOutcome>;
}

export type DiffChangeErrorProps = ComponentProps<typeof parts.ChangeError>;

export function DiffChangeError(props: DiffChangeErrorProps) {
  return (
    <parts.ChangeError {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.ChangeError>
  );
}

export type DiffPairProps = ComponentProps<typeof parts.Pair>;

/** In the split layout, an old line beside the new one, unless you pass children. */
export function DiffPair(props: DiffPairProps) {
  return (
    <parts.Pair {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <DiffLine value={state.old} />
            <DiffLine value={state.new} />
          </>
        ))}
    </parts.Pair>
  );
}

export type DiffLineProps = ComponentProps<typeof parts.Line>;

/** A line: its numbers, its sign and its code, unless you pass children. */
export function DiffLine(props: DiffLineProps) {
  return (
    <parts.Line {...omit(props, "children")}>
      {props.children ?? ((state) => <LineCells side={state.side} />)}
    </parts.Line>
  );
}

/** The line's number in the old file, drawn from `data-line`, so a copy holds only code. */
export const DiffOldNumber = parts.OldNumber;
/** The line's number in the new file, drawn from `data-line`. */
export const DiffNewNumber = parts.NewNumber;
/** `+` or `−`, drawn from `data-sign`. */
export const DiffSign = parts.Sign;

const Pieces = (props: { pieces: readonly DiffPiece[] }) => (
  <For each={props.pieces} keyed={false}>
    {(piece) => (
      <span
        style={piece().color ? { color: piece().color } : undefined}
        data-diff-changed={piece().changed ? "" : undefined}
        data-italic={piece().fontStyle === "italic" ? "" : undefined}
        data-bold={piece().fontStyle === "bold" ? "" : undefined}
      >
        {piece().text}
      </span>
    )}
  </For>
);

const Code = (props: { line: DiffLineView }) => (
  <Show
    when={props.line.kind !== "collapsed"}
    fallback={
      <>
        <DiffCollapsed />
        <DiffCollapsedText />
      </>
    }
  >
    <Show when={props.line.comment}>
      <DiffLineComment />
    </Show>
    <Show when={props.line.prefix}>
      <span data-diff-hidden="">{props.line.prefix} </span>
    </Show>
    <Switch fallback={<Pieces pieces={props.line.pieces} />}>
      <Match when={props.line.kind === "add"}>
        <ins>
          <Pieces pieces={props.line.pieces} />
        </ins>
      </Match>
      <Match when={props.line.kind === "remove"}>
        <del>
          <Pieces pieces={props.line.pieces} />
        </del>
      </Match>
    </Switch>
  </Show>
);

export type DiffCodeProps = ComponentProps<typeof parts.Code>;

/**
 * The line's `DiffLineComment` and code, in `ins` or `del` with its changed words marked and hidden words for screen
 * readers, or a collapsed run's `DiffCollapsed` and `DiffCollapsedText`, unless you pass children.
 */
export function DiffCode(props: DiffCodeProps) {
  return (
    <parts.Code {...omit(props, "children")}>
      {props.children ?? ((state) => <Show when={state.line}>{(line) => <Code line={line()} />}</Show>)}
    </parts.Code>
  );
}

export type DiffCollapsedProps = ComponentProps<typeof parts.Collapsed>;

/** "Show 12 lines", unless you pass children. Its name says where they are. */
export function DiffCollapsed(props: DiffCollapsedProps) {
  return (
    <parts.Collapsed {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.Collapsed>
  );
}

export type DiffCollapsedTextProps = ComponentProps<typeof parts.CollapsedText>;

/** The collapsed lines, hidden until find in page matches one, unless you pass children. */
export function DiffCollapsedText(props: DiffCollapsedTextProps) {
  return (
    <parts.CollapsedText {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.CollapsedText>
  );
}

/** Opens the composer on its line, or with Shift on the lines from the one before. Present while `onComment` is set. */
export const DiffLineComment = parts.LineComment;

export type DiffThreadProps = ComponentProps<typeof parts.Thread>;

/** A comment thread's row, under the line it's on, unless you pass children. */
export function DiffThread(props: DiffThreadProps) {
  return <parts.Thread {...omit(props, "children")}>{props.children ?? <DiffThreadCell />}</parts.Thread>;
}

export type DiffThreadCellProps = ComponentProps<typeof parts.ThreadCell>;

/** The thread's title, comments, error, Reply and Resolve, unless you pass children. */
export function DiffThreadCell(props: DiffThreadCellProps) {
  return (
    <parts.ThreadCell {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <DiffThreadToggle />
            <DiffThreadComments />
            <Show when={state.thread?.error}>{(error) => <span data-diff-error="">{error()}</span>}</Show>
            <span data-diff-thread-actions="">
              <DiffThreadReply />
              <DiffThreadResolve />
            </span>
          </>
        ))}
    </parts.ThreadCell>
  );
}

export type DiffThreadToggleProps = ComponentProps<typeof parts.ThreadToggle>;

/** "Line 12", its status and "2 comments", which opens and folds the thread, unless you pass children. */
export function DiffThreadToggle(props: DiffThreadToggleProps) {
  return (
    <parts.ThreadToggle {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <span data-diff-thread-title="">{state.title}</span>
            <Show when={state.status}>
              <span data-diff-thread-status="">{state.status}</span>
            </Show>
            <span data-diff-thread-count="">{state.count}</span>
          </>
        ))}
    </parts.ThreadToggle>
  );
}

export type DiffThreadCommentsProps = ComponentProps<typeof parts.ThreadComments>;

/** A `DiffComment` for each comment, while the thread is open, unless you pass children. */
export function DiffThreadComments(props: DiffThreadCommentsProps) {
  return (
    <parts.ThreadComments {...omit(props, "children")}>
      {props.children ?? ((state) => <For each={state.comments}>{(key) => <DiffComment value={key} />}</For>)}
    </parts.ThreadComments>
  );
}

export type DiffCommentProps = ComponentProps<typeof parts.Comment>;

/** Its author's name and its text, unless you pass children. */
export function DiffComment(props: DiffCommentProps) {
  return (
    <parts.Comment {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <Show when={state.author}>
              <span data-diff-comment-author="">{state.author}</span>
            </Show>
            <div data-diff-comment-body="">
              <Loading fallback={state.body}>
                <CommentMarkdown source={state.body} />
              </Loading>
            </div>
            <Show when={state.canEdit || state.canDelete}>
              <div data-diff-comment-actions="">
                <DiffCommentEdit>{(edit) => edit.text}</DiffCommentEdit>
                <DiffCommentDelete>{(remove) => remove.text}</DiffCommentDelete>
              </div>
            </Show>
            <Show when={state.error}>
              <span data-diff-error="">{state.error}</span>
            </Show>
          </>
        ))}
    </parts.Comment>
  );
}
export const DiffCommentEdit = parts.CommentEdit;
export const DiffCommentDelete = parts.CommentDelete;

export type DiffThreadReplyProps = ComponentProps<typeof parts.ThreadReply>;

/** "Reply", unless you pass children. */
export function DiffThreadReply(props: DiffThreadReplyProps) {
  return (
    <parts.ThreadReply {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.ThreadReply>
  );
}

export type DiffThreadResolveProps = ComponentProps<typeof parts.ThreadResolve>;

/** "Resolve" or "Reopen", unless you pass children. Present while `onResolve` is set. */
export function DiffThreadResolve(props: DiffThreadResolveProps) {
  return (
    <parts.ThreadResolve {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.ThreadResolve>
  );
}

export type DiffComposerProps = ComponentProps<typeof parts.Composer>;

/** The row a comment or reply is written in, unless you pass children. */
export function DiffComposer(props: DiffComposerProps) {
  return (
    <parts.Composer {...omit(props, "children")}>{props.children ?? <DiffComposerCell />}</parts.Composer>
  );
}

export type DiffComposerCellProps = ComponentProps<typeof parts.ComposerCell>;

/** The text box, its error, Cancel and Comment, unless you pass children. Mod+Enter sends, Escape closes. */
export function DiffComposerCell(props: DiffComposerCellProps) {
  return (
    <parts.ComposerCell {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <Show when={state.input}>
              {(input) => (
                <Loading fallback={<span data-diff-composer-fallback="" />}>
                  <KindTextarea
                    controller={input().controller}
                    defaultValue={input().defaultValue}
                    readonly={input().readOnly}
                    aria-label={input().label}
                    placeholder={input().placeholder}
                    rows={3}
                  />
                </Loading>
              )}
            </Show>
            <Show when={state.composer?.error}>{(error) => <span data-diff-error="">{error()}</span>}</Show>
            <span data-diff-composer-actions="">
              <DiffComposerCancel />
              <DiffComposerSubmit />
            </span>
          </>
        ))}
    </parts.ComposerCell>
  );
}

export type DiffComposerCancelProps = ComponentProps<typeof parts.ComposerCancel>;

/** "Cancel", which closes the composer and drops what's written, unless you pass children. */
export function DiffComposerCancel(props: DiffComposerCancelProps) {
  return (
    <parts.ComposerCancel {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.ComposerCancel>
  );
}

export type DiffComposerSubmitProps = ComponentProps<typeof parts.ComposerSubmit>;

/** "Comment", "Reply" or "Sending…", unless you pass children. */
export function DiffComposerSubmit(props: DiffComposerSubmitProps) {
  return (
    <parts.ComposerSubmit {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.ComposerSubmit>
  );
}

// A side of a pair shows its own number, and draws its sign in its code.
function LineCells(props: { side: DiffLineView["side"] }) {
  return (
    <>
      <Show when={props.side !== "new"}>
        <DiffOldNumber />
      </Show>
      <Show when={props.side !== "old"}>
        <DiffNewNumber />
      </Show>
      <Show when={!props.side}>
        <DiffSign />
      </Show>
      <DiffCode />
    </>
  );
}

function Toggles() {
  return (
    <>
      <DiffSplitToggle />
      <DiffWrapToggle />
      <DiffWhitespaceToggle />
    </>
  );
}

function FileParts(props: { single: boolean; canComment: boolean }) {
  return (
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
      <Show when={props.canComment}>
        <DiffFileHeaderActions>
          <DiffFileComment>{(comment) => comment.text}</DiffFileComment>
        </DiffFileHeaderActions>
      </Show>
      {/* A single file has no summary above it to hold the tools. */}
      <Show when={props.single}>
        <DiffTools />
      </Show>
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
}

function SummaryParts() {
  return (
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
}

function DefaultParts() {
  return (
    <>
      <DiffSummary />
      <DiffList />
    </>
  );
}
