import type { DiffDecision, DiffFile, DiffThread } from "../../types/index.js";
import type { Translate } from "../messages.js";
import { type DiffMessages, diffEnglish } from "./messages.js";
import { type DiffRows, rowsIgnoringSpace } from "./rows.js";
import { isSpacingOnly } from "./table.js";

/** What a person can do to an edit that's already applied. */
export type DiffAction = "keep" | "undo";

/** A file's row, in the list or as a one-file Diff's header. */
export interface DiffFileView {
  path: string;
  /** The path before a rename, else `undefined`. */
  oldPath: string | undefined;
  status: NonNullable<DiffFile["status"]>;
  /** "Added", "Deleted" or "Renamed"; empty for a modified file. */
  statusText: string;
  added: number;
  removed: number;
  /** "+4 −2", the zero side left out; empty while streaming or without changes. */
  counts: string;
  /** "4 additions, 2 deletions", for the counts. */
  countsName: string;
  streaming: boolean;
  /** "Binary file, not shown", "Renamed, no changes" or "No changes", in place of lines. */
  note: string;
  changeCount: number;
  /** The file's outcome once it, or every one of its changes, is decided. */
  decision: DiffDecision | undefined;
  /** What's being sent for the file, until the host reports a decision. */
  working: DiffAction | undefined;
  /** "Kept", "Undone", "Keeping…" or "Undoing…"; empty while undecided. */
  outcome: string;
  /** "Couldn't undo `auth.ts`" after a call for the file failed. */
  error: string;
  /** Whether Keep and Undo show for the file. */
  actionable: boolean;
  /** Whether the lines show their numbers: `DiffFile.lineNumbers`. */
  lineNumbers: boolean;
  /** The widest line number's digits, so the number columns don't move as lines stream. */
  digits: number;
  /** "2 comments" in its threads; empty without any. */
  comments: string;
}

/**
 * A change's header: "Change 1 of 2 · line 19", or "Change 1 of 2" without line numbers, with its own Keep and Undo.
 * With whitespace ignored, "Change 1 of 2 · line 19 · only spacing" for one that changes nothing else.
 */
export interface DiffChangeView {
  path: string;
  index: number;
  title: string;
  decision: DiffDecision | undefined;
  working: DiffAction | undefined;
  outcome: string;
  error: string;
  actionable: boolean;
}

export interface DiffSummaryView {
  /** "4 files changed", "Editing 2 files" or "All changes reviewed". */
  title: string;
  added: number;
  removed: number;
  counts: string;
  countsName: string;
  /** "2 of 4 reviewed" or "3 kept, 1 undone"; empty until something is decided. */
  progress: string;
  allReviewed: boolean;
  /** How many files Keep all and Undo all would act on. */
  undecided: number;
  /** "Undo all 4 files?" */
  question: string;
}

export interface DiffContentsInput {
  t?: Translate<DiffMessages>;
  files: readonly DiffFile[];
  parsed: ReadonlyMap<string, DiffRows>;
  ignoreWhitespace: boolean;
  working: Readonly<Record<string, DiffAction>>;
  errors: Readonly<Record<string, DiffAction>>;
  perChange: boolean;
  canKeep: boolean;
  canUndo: boolean;
  threads: readonly DiffThread[];
  loadStates?: ReadonlyMap<string, { state: "loading" | "requested" | "error" }>;
}

/** Everything the parts show but the lines. */
export interface DiffContents {
  paths: readonly string[];
  files: Record<string, DiffFileView>;
  changes: Record<string, DiffChangeView>;
  summary: DiffSummaryView;
  streaming: boolean;
}

const MINUS = "\u2212";

/** "+4 −2", with the zero side left out. */
export const diffCounts = (added: number, removed: number): string =>
  [
    added > 0 && `+${added.toLocaleString("en-US")}`,
    removed > 0 && `${MINUS}${removed.toLocaleString("en-US")}`,
  ]
    .filter(Boolean)
    .join(" ");

/** "4 additions, 2 deletions", with the zero side left out. */
export const diffCountsName = (added: number, removed: number, t = diffEnglish): string =>
  [added > 0 && t("additions", { count: added }), removed > 0 && t("deletions", { count: removed })]
    .filter(Boolean)
    .join(", ");

/** The last part of a path, as announcements and errors name a file. */
export const fileName = (path: string): string => path.slice(path.lastIndexOf("/") + 1) || path;

/** A file's or a change's target key: the path, or the path and the change's index. */
export const targetKey = (path: string, change?: number): string =>
  change === undefined ? path : `${path}#${change}`;

/** "Kept `auth.ts`", "Undid change 2 of `auth.ts`", "Undid 4 files". */
export const diffAnnouncement = (
  action: DiffAction,
  path?: string,
  change?: number,
  count = 0,
  t = diffEnglish,
): string => {
  const keep = action === "keep";
  if (path === undefined) return t(keep ? "keptFiles" : "undidFiles", { count });
  const name = fileName(path);
  return change === undefined
    ? t(keep ? "keptFile" : "undidFile", { name })
    : t(keep ? "keptChange" : "undidChange", { name, index: change + 1 });
};

/** "Couldn't undo `auth.ts`", "Couldn't keep change 2", "Couldn't undo all changes". */
export const diffError = (
  action: DiffAction | undefined,
  path?: string,
  change?: number,
  t = diffEnglish,
): string => {
  if (!action) return "";
  const keep = action === "keep";
  if (path === undefined) return t(keep ? "keepAllError" : "undoAllError");
  return change === undefined
    ? t(keep ? "keepFileError" : "undoFileError", { name: fileName(path) })
    : t(keep ? "keepChangeError" : "undoChangeError", { index: change + 1 });
};

const outcomeText = (
  decision: DiffDecision | undefined,
  working: DiffAction | undefined,
  t: Translate<DiffMessages>,
) => {
  if (decision) return t(decision);
  if (working) return t(working === "keep" ? "keeping" : "undoing");
  return "";
};

/** A change's decision, or its file's. A file whose changes are numbered another way than the host's has only its own. */
export const changeDecision = (
  file: DiffFile,
  rows: DiffRows | undefined,
  change: number,
): DiffDecision | undefined =>
  file.decision ?? (rows?.approximate ? undefined : file.changes?.[change]?.decision);

/** Whether a file is decided: by its own decision, or every change of it. */
export const fileDecision = (file: DiffFile, rows: DiffRows | undefined): DiffDecision | undefined => {
  if (file.decision) return file.decision;
  if (!rows?.hunks.length) return undefined;
  const decisions = rows.hunks.map((_, i) => changeDecision(file, rows, i));
  if (decisions.some((decision) => decision === undefined)) return undefined;
  // A file with any change kept still holds edits.
  return decisions.includes("kept") ? "kept" : "undone";
};

/** A record's own value: a file can be named `constructor`, which every object has. */
export const ownValue = <Value>(record: Readonly<Record<string, Value>>, key: string): Value | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined;

const noteOf = (
  file: DiffFile,
  rows: DiffRows | undefined,
  status: DiffFileView["status"],
  t: Translate<DiffMessages>,
) => {
  if (!rows || rows.hunks.length > 0 || file.streaming) return "";
  if (rows.binary) return t("binaryFile");
  return t(status === "renamed" ? "renamedNoChanges" : "noChanges");
};

const shallowSame = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((value, i) => shallowSame(value, b[i]));
  }
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => {
      const value = (a as Record<string, unknown>)[key];
      const other = (b as Record<string, unknown>)[key];
      return value === other || (Array.isArray(value) && shallowSame(value, other));
    })
  );
};

/** `next`, with each entry `previous` already had in an equal form kept, and `previous` itself when nothing changed. */
export function keepSame<Value>(
  previous: Record<string, Value>,
  next: Record<string, Value>,
): Record<string, Value> {
  let changed = Object.keys(previous).length !== Object.keys(next).length;
  for (const key of Object.keys(next)) {
    const old = previous[key];
    if (old !== undefined && shallowSame(old, next[key])) next[key] = old;
    else changed = true;
  }
  return changed ? next : previous;
}

/** The digits of the widest line number, a folded line's included, so showing one moves nothing. */
const digitsOf = ({ hunks, end }: DiffRows) => {
  let last = 1;
  for (const row of [...(hunks.at(-1)?.rows ?? []), ...end]) {
    const line = row.lines?.at(-1) ?? row;
    last = Math.max(last, line.oldLine ?? 0, line.newLine ?? 0);
  }
  return String(last).length;
};

export function diffContents(input: DiffContentsInput): DiffContents {
  const { files: list, parsed, working, errors, perChange, t = diffEnglish } = input;
  const streaming = list.some((file) => file.streaming);
  const files: Record<string, DiffFileView> = {};
  const changes: Record<string, DiffChangeView> = {};
  const paths: string[] = [];
  let added = 0;
  let removed = 0;
  let reviewed = 0;
  let kept = 0;
  let undone = 0;
  const commentCounts = new Map<string, number>();
  for (const thread of input.threads) {
    commentCounts.set(thread.path, (commentCounts.get(thread.path) ?? 0) + thread.comments.length);
  }

  for (const file of list) {
    const path = file.path;
    if (Object.hasOwn(files, path)) continue;
    paths.push(path);
    const rows = parsed.get(path);
    const hunks = rows?.hunks ?? [];
    const status = file.status ?? rows?.file.status ?? (file.oldPath ? "renamed" : "modified");
    const oldPath = file.oldPath ?? rows?.file.oldPath;
    const decision = fileDecision(file, rows);
    const fileWorking = ownValue(working, path);
    const canDecide = !streaming && (input.canKeep || input.canUndo);
    const numbers = file.lineNumbers !== false;
    const unloaded = file.loaded === false;
    const load = input.loadStates?.get(path)?.state;
    const fileAdded = unloaded ? (file.additions ?? 0) : (rows?.added ?? 0);
    const fileRemoved = unloaded ? (file.deletions ?? 0) : (rows?.removed ?? 0);
    added += fileAdded;
    removed += fileRemoved;
    if (decision) {
      reviewed++;
      if (decision === "kept") kept++;
      else undone++;
    }

    if (hunks.length > 1) {
      hunks.forEach((hunk, index) => {
        const changeWorking = working[targetKey(path, index)] ?? fileWorking;
        const changeOwn = file.decision ? undefined : changeDecision(file, rows, index);
        const shownWorking = file.decision || changeOwn ? undefined : changeWorking;
        const title = [
          t("changeTitle", { index: index + 1, count: hunks.length }),
          numbers && t("line", { line: hunk.line }),
          input.ignoreWhitespace && isSpacingOnly(rowsIgnoringSpace(hunk)) && t("onlySpacing"),
        ];
        changes[`${path}#h${index}`] = {
          path,
          index,
          title: title.filter(Boolean).join(" · "),
          decision: changeOwn,
          working: shownWorking,
          outcome: outcomeText(changeOwn, shownWorking, t),
          error: diffError(ownValue(errors, targetKey(path, index)), path, index, t),
          actionable:
            canDecide &&
            perChange &&
            !rows?.approximate &&
            !decision &&
            !changeOwn &&
            !changeWorking &&
            !fileWorking,
        };
      });
    }
    files[path] = {
      path,
      oldPath: oldPath && oldPath !== path ? oldPath : undefined,
      status,
      statusText: status === "modified" ? "" : t(status),
      added: fileAdded,
      removed: fileRemoved,
      counts: file.streaming ? "" : diffCounts(fileAdded, fileRemoved),
      countsName: file.streaming ? "" : diffCountsName(fileAdded, fileRemoved, t),
      streaming: file.streaming === true,
      note: unloaded
        ? load === "error"
          ? t("loadFailed")
          : load === "loading"
            ? t("loading")
            : t("notLoaded")
        : noteOf(file, rows, status, t),
      changeCount: hunks.length,
      decision,
      working: decision ? undefined : fileWorking,
      outcome: outcomeText(decision, decision ? undefined : fileWorking, t),
      error: diffError(ownValue(errors, path), path, undefined, t),
      actionable: canDecide && !decision && !fileWorking,
      lineNumbers: numbers,
      digits: rows ? digitsOf(rows) : 1,
      comments: commentCounts.has(path) ? t("comments", { count: commentCounts.get(path) ?? 0 }) : "",
    };
  }

  const count = paths.length;
  const allReviewed = count > 0 && reviewed === count && !streaming;
  const undecided = count - reviewed;
  return {
    paths,
    files,
    changes,
    streaming,
    summary: {
      title: streaming
        ? t("editingFiles", { count })
        : allReviewed
          ? t("allReviewed")
          : t("filesChanged", { count }),
      added,
      removed,
      counts: streaming || allReviewed ? "" : diffCounts(added, removed),
      countsName: streaming || allReviewed ? "" : diffCountsName(added, removed, t),
      progress: allReviewed
        ? [kept > 0 && t("keptCount", { count: kept }), undone > 0 && t("undoneCount", { count: undone })]
            .filter(Boolean)
            .join(", ")
        : reviewed > 0
          ? t("reviewedCount", { reviewed, count })
          : "",
      allReviewed,
      undecided,
      question: t("undoQuestion", { count: undecided }),
    },
  };
}
