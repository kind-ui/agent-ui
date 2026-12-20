// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { UIMessage } from "ai";
import type { DiffDecision, DiffFile } from "../../types/index.js";
import { diffFiles, rendererFor, type ToolRendererSets } from "./renderers.js";
import type { ChatViewMessage, ChatViewPart } from "./types.js";

type Step = Extract<Extract<ChatViewPart, { type: "step" }>["step"], { kind: "tool" }>;

/** Lines of unchanged context kept on each side of a change, as Diff keeps. */
const CONTEXT = 3;

const linesOf = (text: string) => {
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
};

const range = (start: number, count: number) => (count === 0 ? `${start - 1},0` : `${start},${count}`);

/**
 * One change from `before` to `after`: the lines they share at either end are its context, and the lines between are
 * removed and added, so each call reads as one change. Diff marks the words that differ.
 */
function hunkOf(before: string, after: string): string {
  const old = linesOf(before);
  const next = linesOf(after);
  let start = 0;
  while (start < old.length && start < next.length && old[start] === next[start]) start++;
  let end = 0;
  while (
    end < old.length - start &&
    end < next.length - start &&
    old[old.length - 1 - end] === next[next.length - 1 - end]
  )
    end++;
  if (start === old.length && start === next.length) return "";
  const from = start - Math.min(CONTEXT, start);
  const trail = Math.min(CONTEXT, end);
  const lead = old.slice(from, start).map((line) => ` ${line}`);
  const removed = old.slice(start, old.length - end).map((line) => `-${line}`);
  const added = next.slice(start, next.length - end).map((line) => `+${line}`);
  const tail = old.slice(old.length - end, old.length - end + trail).map((line) => ` ${line}`);
  const header = `@@ -${range(from + 1, lead.length + removed.length + tail.length)} +${range(from + 1, lead.length + added.length + tail.length)} @@`;
  return `${[header, ...lead, ...removed, ...added, ...tail].join("\n")}\n`;
}

/** A file's changes as patch hunks: a patch's own, from its first `@@`, or one built from `before` and `after`. */
function hunksOf(file: DiffFile): string {
  if (file.patch !== undefined) {
    const at = file.patch.search(/^@@ /m);
    if (at < 0) return "";
    const hunks = file.patch.slice(at);
    return hunks.endsWith("\n") ? hunks : `${hunks}\n`;
  }
  if (file.before === undefined && file.after === undefined) return "";
  return hunkOf(file.before ?? "", file.after ?? "");
}

/** A file with the `status` and `oldPath` its patch's headers say, which merging drops with the headers. */
function withHeaders(file: DiffFile): DiffFile {
  if (file.patch === undefined || (file.status && file.oldPath)) return file;
  const at = file.patch.search(/^@@ /m);
  const head = at < 0 ? file.patch : file.patch.slice(0, at);
  const renamed = /^rename from (.+)$/m.exec(head)?.[1];
  const status = /^--- \/dev\/null(\s|$)/m.test(head)
    ? "added"
    : /^\+\+\+ \/dev\/null(\s|$)/m.test(head)
      ? "deleted"
      : renamed && "renamed";
  const found = { ...file };
  if (!found.status && status) found.status = status;
  if (!found.oldPath && renamed) found.oldPath = renamed;
  return found;
}

/** A whole file's content, like a write's, or its deletion, which replaces what the turn did to the path before. */
const replaces = (file: DiffFile) =>
  (file.patch === undefined && file.before === "" && file.lineNumbers !== false) || file.status === "deleted";

/** The files of a path's calls as one, each call's changes in order. */
function merged(path: string, calls: DiffFile[]): DiffFile {
  const [first, ...rest] = calls as [DiffFile, ...DiffFile[]];
  if (rest.length === 0) return first;
  const file: DiffFile = { path, patch: calls.map(hunksOf).join("") };
  const status = first.status === "added" ? "added" : calls.findLast((call) => call.status)?.status;
  if (status) file.status = status;
  const oldPath = calls.find((call) => call.oldPath)?.oldPath;
  if (oldPath) file.oldPath = oldPath;
  const language = calls.find((call) => call.language)?.language;
  if (language) file.language = language;
  if (calls.some((call) => call.lineNumbers === false)) file.lineNumbers = false;
  if (calls.some((call) => call.streaming)) file.streaming = true;
  return file;
}

const FILE_CHANGE_STATUS: Record<string, DiffFile["status"]> = {
  create: "added",
  modify: "modified",
  delete: "deleted",
};

// A call that failed, or that a person hasn't approved, changed nothing.
const applied = ({ call }: Step) =>
  call.outcome === undefined &&
  (call.approval === undefined ||
    call.approval.state === "auto" ||
    call.approval.decision?.approved === true);

/**
 * The files a turn changed, one per path, for Change Review or one Diff: every call its renderers show as a Diff
 * (a `diffTool`, like `harnessTools()`'s `edit`, `write` and `apply_patch`), in order, a subagent's included. A path
 * changed by several calls is one file whose changes are each call's, in order, and a write replaces the calls
 * before it. A coding agent's `fileChange` row lists its path with no changes. Calls that failed or that wait for an
 * approval are left out, and a file is `streaming` while a call's input is.
 */
export function turnChanges<Node>(
  message: { parts: readonly ChatViewPart[] },
  renderers: ToolRendererSets<Node>,
): DiffFile[] {
  const paths = new Map<string, { status?: DiffFile["status"]; calls: DiffFile[] }>();
  const read = (parts: readonly ChatViewPart[]) => {
    for (const part of parts) {
      if (part.type !== "step" || part.step.kind !== "tool") continue;
      const step = part.step;
      if (step.parts) read(step.parts);
      if (!applied(step)) continue;
      const renderer = rendererFor(renderers, step.call);
      if (renderer?.diff) {
        for (const file of diffFiles(renderer.diff, step).map(withHeaders)) {
          const entry = paths.get(file.path);
          if (!entry) paths.set(file.path, { calls: [file] });
          else if (replaces(file)) entry.calls = [file];
          else entry.calls.push(file);
        }
      } else if (renderer?.row && step.call.name === "fileChange") {
        const { event, path } = (step.call.input.value ?? {}) as { event?: unknown; path?: unknown };
        if (typeof path !== "string" || paths.has(path)) continue;
        const status = typeof event === "string" ? FILE_CHANGE_STATUS[event] : undefined;
        paths.set(path, status ? { status, calls: [] } : { calls: [] });
      }
    }
  };
  read(message.parts);
  return [...paths].map(([path, { status, calls }]) => {
    if (calls.length > 0) return merged(path, calls);
    return status ? { path, status } : { path };
  });
}

/** What Keep or Undo acts on, as Diff's target: a file, one of its changes, or with no path every undecided file. */
export type ChatChangeTarget = { path?: string; change?: number };

/** `ChatConversation`'s `changes`: the row under each turn that changed files, and the Change Review it opens. */
export interface ChatChanges<UI extends UIMessage = UIMessage> {
  /**
   * A turn's files, like your git diff of what it changed; return `undefined` for `turnChanges`' files. Report
   * decisions you made elsewhere in each file's `decision`.
   */
  files?: (message: ChatViewMessage<UI>) => DiffFile[] | undefined;
  /** Offers Keep. Once its promise resolves, the row shows the target kept. */
  onKeep?: (target: ChatChangeTarget, message: ChatViewMessage<UI>) => unknown;
  /** Offers Undo. Once its promise resolves, the row shows the target undone. */
  onUndo?: (target: ChatChangeTarget, message: ChatViewMessage<UI>) => unknown;
  /** Called with the turn's files when Review is pressed, in place of opening the review under the turn. */
  onReview?: (files: DiffFile[], message: ChatViewMessage<UI>) => void;
}

/** The decisions a turn's row made, by file path, or `path#change` for one change. */
export type ChatChangeDecisions = Readonly<Record<string, DiffDecision>>;

const decisionKey = (path: string, change?: number) => (change === undefined ? path : `${path}#${change}`);

/** The files with the row's own decisions over them, so Diff shows Kept or Undone once a call resolved. */
export function withDecisions(files: DiffFile[], decided: ChatChangeDecisions): DiffFile[] {
  if (Object.keys(decided).length === 0) return files;
  return files.map((file) => {
    const own = decided[file.path];
    const changes = (file.changes ?? []).slice();
    let changed = false;
    for (const [key, decision] of Object.entries(decided)) {
      const hash = key.lastIndexOf("#");
      if (hash < 0 || key.slice(0, hash) !== file.path) continue;
      changes[Number(key.slice(hash + 1))] = { decision };
      changed = true;
    }
    if (!own && !changed) return file;
    return { ...file, ...(own && !file.decision && { decision: own }), ...(changed && { changes }) };
  });
}

/** The row's decisions after a call for `target` resolved: the target's, or every undecided file's for "all". */
export function decide(
  decided: ChatChangeDecisions,
  files: DiffFile[],
  target: ChatChangeTarget,
  decision: DiffDecision,
): ChatChangeDecisions {
  if (target.path !== undefined) return { ...decided, [decisionKey(target.path, target.change)]: decision };
  const next: Record<string, DiffDecision> = { ...decided };
  for (const file of withDecisions(files, decided)) if (!file.decision) next[file.path] = decision;
  return next;
}
