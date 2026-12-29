import { diffArrays, diffWordsWithSpace, parsePatch, type StructuredPatchHunk, structuredPatch } from "diff";
import type { DiffFile, DiffHunkInput } from "../../types/index.js";
import type { Token } from "../code-block/code-block.js";

/** A piece of a changed line: `changed` marks text its paired line doesn't have. */
export interface DiffWord {
  text: string;
  changed: boolean;
}

/** A row of a file's diff: a line, or a run of unchanged lines folded away. */
export interface DiffRow {
  /** Stays the same while the row's change is kept, so a row keeps its element as a patch streams. */
  key: string;
  kind: "context" | "add" | "remove" | "collapsed";
  /** The change (hunk) the row belongs to. Unchanged lines between changes belong to none. */
  change?: number;
  oldLine?: number;
  newLine?: number;
  /** The line without its sign. Empty for a collapsed run. */
  text: string;
  /** The old line, on a line that differs from it only in spacing while whitespace is ignored. */
  before?: DiffRow;
  /** A collapsed run's unchanged lines. */
  lines?: readonly DiffRow[];
}

/** One change (hunk): its rows, where it starts, and what it adds and removes. */
export interface DiffHunk {
  offset: number;
  /** The line it starts at in the new file, or in the old one when it only removes. */
  line: number;
  /** The unchanged lines before it, folded away, which belong to no change. */
  gap: readonly DiffRow[];
  rows: readonly DiffRow[];
  added: number;
  removed: number;
  /** Where a patch's change sits in each file, which places the unchanged lines from a full text around it. */
  span?: Pick<DiffHunkInput, "oldStart" | "oldLines" | "newStart" | "newLines">;
}

export interface DiffRowsInput {
  patch?: string | undefined;
  hunks?: readonly DiffHunkInput[] | undefined;
  before?: string | undefined;
  after?: string | undefined;
}

export interface DiffRows {
  input: DiffRowsInput;
  /** What a patch's headers say about the file. */
  file: Partial<DiffFile>;
  /** A patch's `Binary files … differ`, or a file given no text at all. */
  binary: boolean;
  /** Whether the changes may be numbered another way than a full comparison would, so only whole files can be decided. */
  approximate: boolean;
  hunks: readonly DiffHunk[];
  /** Unchanged lines after the last change, folded away. */
  end: readonly DiffRow[];
  added: number;
  removed: number;
}

/** Lines of unchanged context kept on each side of a change. */
const CONTEXT = 3;
/** Past this share of the longer line changed, word marks stop helping: about 25% edit distance over both lines. */
const PAIR_DISTANCE = 0.5;
/** Blocks of changed lines larger than this aren't paired, so pairing stays cheap. */
const PAIR_LIMIT = 40;
/** Lines longer than this, like a minified file's, get no word marks and no highlighting. */
export const LONG_LINE = 1000;

const sameRow = (a: DiffRow, b: DiffRow): boolean =>
  a.key === b.key &&
  a.kind === b.kind &&
  a.change === b.change &&
  a.oldLine === b.oldLine &&
  a.newLine === b.newLine &&
  a.text === b.text &&
  (a.lines?.length ?? 0) === (b.lines?.length ?? 0);

/** Joins marks that one unchanged character splits, so a line reads as a few marks rather than many. */
function mergeMarks(words: DiffWord[]): DiffWord[] {
  const merged: DiffWord[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i] as DiffWord;
    const last = merged.at(-1);
    const next = words[i + 1];
    if (!word.changed && word.text.length === 1 && last?.changed && next?.changed) {
      last.text += word.text + next.text;
      i++;
    } else if (last && last.changed === word.changed) last.text += word.text;
    else merged.push({ ...word });
  }
  return merged;
}

/** The two lines' words, or `undefined` when they differ too much to mark. */
export function pairedWords(before: string, after: string) {
  if (before.length > LONG_LINE || after.length > LONG_LINE) return undefined;
  const changes = diffWordsWithSpace(before, after);
  let removed = 0;
  let added = 0;
  for (const change of changes) {
    if (change.removed) removed += change.value.length;
    if (change.added) added += change.value.length;
  }
  const longest = Math.max(before.length, after.length);
  if (longest === 0 || Math.max(removed, added) / longest > PAIR_DISTANCE) return undefined;
  const side = (skip: "added" | "removed", mark: "added" | "removed") =>
    mergeMarks(
      changes
        .filter((change) => !change[skip])
        .map((change) => ({ text: change.value, changed: change[mark] })),
    );
  return { before: side("added", "removed"), after: side("removed", "added"), changed: removed + added };
}

/** Removed lines and the added lines that replace them, which sit side by side in the split layout. */
export interface DiffBlock {
  removed: readonly DiffRow[];
  added: readonly DiffRow[];
}

/** Each changed row's block. */
export function diffBlocks(rows: readonly DiffRow[]): ReadonlyMap<DiffRow, DiffBlock> {
  const blocks = new Map<DiffRow, DiffBlock>();
  let block: { removed: DiffRow[]; added: DiffRow[] } | undefined;
  for (const row of rows) {
    if (row.kind !== "add" && row.kind !== "remove") {
      block = undefined;
      continue;
    }
    if (!block || (row.kind === "remove" && block.added.length > 0)) block = { removed: [], added: [] };
    (row.kind === "remove" ? block.removed : block.added).push(row);
    blocks.set(row, block);
  }
  return blocks;
}

/** The lines of a block that read as edits of each other: each removed line's added one, and both lines' words. */
export interface BlockPairs {
  added: ReadonlyMap<DiffRow, DiffRow>;
  words: ReadonlyMap<DiffRow, readonly DiffWord[]>;
}

const blockPairs = new WeakMap<DiffBlock, BlockPairs>();

/** How many comparisons pairing a block takes, or `Infinity` for one too large to pair. */
export const pairingCost = ({ removed, added }: DiffBlock): number =>
  Math.max(removed.length, added.length) > PAIR_LIMIT
    ? Number.POSITIVE_INFINITY
    : removed.length * added.length;

/**
 * Pairs each removed line with the most similar added line after the last pair, not the one at its position. A pair
 * past the distance is skipped.
 */
export function pairsOf(block: DiffBlock): BlockPairs {
  const known = blockPairs.get(block);
  if (known) return known;
  const pairs = new Map<DiffRow, DiffRow>();
  const words = new Map<DiffRow, readonly DiffWord[]>();
  const paired = { added: pairs, words };
  blockPairs.set(block, paired);
  if (pairingCost(block) === Number.POSITIVE_INFINITY) return paired;
  const { removed, added } = block;
  let from = 0;
  for (const before of removed) {
    let best: { index: number; words: NonNullable<ReturnType<typeof pairedWords>> } | undefined;
    for (let j = from; j < added.length; j++) {
      const pair = pairedWords(before.text, (added[j] as DiffRow).text);
      if (pair && (!best || pair.changed < best.words.changed)) best = { index: j, words: pair };
    }
    if (!best) continue;
    const after = added[best.index] as DiffRow;
    pairs.set(before, after);
    words.set(before, best.words.before);
    words.set(after, best.words.after);
    from = best.index + 1;
  }
  return paired;
}

/** A run of unchanged lines folded into one row. */
export const collapse = (key: string, lines: readonly DiffRow[]): DiffRow => ({
  key,
  kind: "collapsed",
  ...(lines[0]?.oldLine !== undefined && { oldLine: lines[0].oldLine }),
  ...(lines[0]?.newLine !== undefined && { newLine: lines[0].newLine }),
  text: "",
  lines,
});

/**
 * Folds unchanged runs, keeping 3 lines beside each change. A run at either end of the rows, with a change on one
 * side only, folds with `edges`.
 */
function foldRuns(rows: readonly DiffRow[], edges = false): DiffRow[] {
  const folded: DiffRow[] = [];
  let run: DiffRow[] = [];
  const flush = (beforeChange: boolean) => {
    const start = folded.length > 0 ? CONTEXT : 0;
    const end = run.length - (beforeChange ? CONTEXT : 0);
    if (end > start && (edges || (start > 0 && beforeChange))) {
      const hidden = run.slice(start, end);
      folded.push(...run.slice(0, start), collapse(`${hidden[0]?.key}c`, hidden), ...run.slice(end));
    } else for (const row of run) folded.push(row);
    run = [];
  };
  for (const row of rows) {
    if (row.kind === "context") {
      run.push(row);
      continue;
    }
    flush(true);
    folded.push(row);
  }
  flush(false);
  return folded;
}

const startLine = (hunk: DiffHunkInput) => (hunk.newLines === 0 ? hunk.oldStart : hunk.newStart);

function hunkRows(hunk: DiffHunkInput, index: number): Omit<DiffHunk, "offset" | "gap"> {
  const rows: DiffRow[] = [];
  let oldLine = hunk.oldStart;
  let newLine = hunk.newStart;
  let added = 0;
  let removed = 0;
  hunk.lines.forEach((line, i) => {
    const sign = line[0];
    const key = `${index}.${i}`;
    const text = line.slice(1);
    if (sign === "-") {
      rows.push({ key, kind: "remove", change: index, oldLine: oldLine++, text });
      removed++;
    } else if (sign === "+") {
      rows.push({ key, kind: "add", change: index, newLine: newLine++, text });
      added++;
    } else if (sign !== "\\") {
      rows.push({ key, kind: "context", change: index, oldLine: oldLine++, newLine: newLine++, text });
    }
  });
  const { oldStart, oldLines, newStart, newLines } = hunk;
  return {
    line: startLine(hunk),
    rows: foldRuns(rows),
    added,
    removed,
    span: { oldStart, oldLines, newStart, newLines },
  };
}

/** Rows with every folded run's lines in its place. */
export const unfolded = (rows: readonly DiffRow[]): DiffRow[] =>
  rows.flatMap((row) => (row.lines ? unfolded(row.lines) : [row]));

const withoutSpace = (row: DiffRow) => row.text.replace(/\s+/g, "");

const spacedRows = new WeakMap<DiffHunk, readonly DiffRow[]>();

/** A change's rows with whitespace ignored: lines that differ only in spacing read as unchanged. */
export function rowsIgnoringSpace(hunk: DiffHunk): readonly DiffRow[] {
  const known = spacedRows.get(hunk);
  if (known) return known;
  const rows = unfolded(hunk.rows);
  const blocks = diffBlocks(rows);
  const next: DiffRow[] = [];
  let last: DiffBlock | undefined;
  for (const row of rows) {
    const block = blocks.get(row);
    if (!block) next.push(row);
    if (!block || block === last) continue;
    last = block;
    const removed = block.removed.values();
    const added = block.added.values();
    const runs = diffArrays(
      block.removed.map(withoutSpace),
      block.added.map(withoutSpace),
      editLimit(block.removed.length, block.added.length),
    );
    // Too different to compare, so it stays a change.
    for (const run of runs ?? [
      { count: block.removed.length, removed: true, added: false },
      { count: block.added.length, removed: false, added: true },
    ]) {
      for (let i = 0; i < run.count; i++) {
        if (run.removed) next.push(removed.next().value as DiffRow);
        else if (run.added) next.push(added.next().value as DiffRow);
        else {
          const before = removed.next().value as DiffRow;
          const { oldLine } = before;
          next.push({
            ...(added.next().value as DiffRow),
            kind: "context",
            ...(oldLine !== undefined && { oldLine }),
            before,
          });
        }
      }
    }
  }
  const folded = foldRuns(next, true);
  spacedRows.set(hunk, folded);
  return folded;
}

const HUNK_HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/;

/** Parses one hunk's text. A hunk still streaming in is short of the lines its header counts, so they're counted. */
function parseHunk(text: string): StructuredPatchHunk | undefined {
  try {
    return parsePatch(text)[0]?.hunks[0];
  } catch {
    const lines = text.split("\n");
    if (lines.at(-1) === "") lines.pop();
    const match = HUNK_HEADER.exec(lines[0] ?? "");
    if (!match) return undefined;
    const body = lines.slice(1);
    const count = (skip: string) => body.filter((line) => line[0] !== skip && line[0] !== "\\").length;
    const header = `@@ -${match[1]},${count("+")} +${match[2]},${count("-")} @@${match[3]}`;
    try {
      return parsePatch([header, ...body].join("\n"))[0]?.hunks[0];
    } catch {
      return undefined;
    }
  }
}

const withoutPrefix = (name: string | undefined) =>
  name === undefined || name === "/dev/null" ? undefined : name.replace(/^[ab]\//, "");

function fileOf(head: string): { file: Partial<DiffFile>; binary: boolean } {
  let index: ReturnType<typeof parsePatch>[number] | undefined;
  try {
    index = parsePatch(head)[0];
  } catch {
    return { file: {}, binary: false };
  }
  const binary = index?.isBinary === true || /^GIT binary patch$/m.test(head);
  const oldPath = withoutPrefix(index?.oldFileName);
  const path = withoutPrefix(index?.newFileName);
  let file: Partial<DiffFile> = {};
  if (index?.oldFileName === "/dev/null" && path) file = { path, status: "added" };
  else if (index?.newFileName === "/dev/null" && oldPath) file = { path: oldPath, status: "deleted" };
  else if (oldPath && path && (index?.isRename || oldPath !== path))
    file = { path, oldPath, status: "renamed" };
  else if (path) file = { path, status: "modified" };
  return { file, binary };
}

const hunkOffsets = (patch: string) => {
  const offsets: number[] = [];
  const pattern = /^@@ /gm;
  for (let match = pattern.exec(patch); match; match = pattern.exec(patch)) offsets.push(match.index);
  return offsets;
};

const total = (hunks: readonly DiffHunk[], key: "added" | "removed") =>
  hunks.reduce((sum, hunk) => sum + hunk[key], 0);

function fromPatch(patch: string, previous: DiffRows | undefined): Omit<DiffRows, "input"> {
  const offsets = hunkOffsets(patch);
  const before = previous?.input.patch;
  // Every hunk but the last was complete before the patch grew, so only the last is parsed again.
  const kept =
    previous && before !== undefined && patch.startsWith(before) ? previous.hunks.slice(0, -1) : [];
  const hunks: DiffHunk[] = [...kept];
  for (let i = kept.length; i < offsets.length; i++) {
    const offset = offsets[i] as number;
    const parsed = parseHunk(patch.slice(offset, offsets[i + 1]));
    if (!parsed) continue;
    const hunk: DiffHunk = { offset, gap: [], ...hunkRows(parsed, i) };
    const last = previous?.hunks[i];
    // A hunk parsed again keeps the rows it already had, so they keep their elements.
    if (last?.offset === offset) {
      hunk.rows = hunk.rows.map((row, r) => {
        const old = last.rows[r];
        return old && sameRow(old, row) ? old : row;
      });
    }
    hunks.push(hunk);
  }
  return {
    ...fileOf(patch.slice(0, offsets[0] ?? patch.length)),
    approximate: false,
    hunks,
    end: [],
    added: total(hunks, "added"),
    removed: total(hunks, "removed"),
  };
}

/**
 * How long a comparison may search: jsdiff looks at up to one step per line of the shorter side for each edit, and a
 * million take about 0.3 s. Past it the search stops at `MAX_EDITS`.
 */
const MAX_STEPS = 1_500_000;
const MAX_EDITS = 1000;
const editLimit = (before: number, after: number): { maxEditLength: number } => ({
  maxEditLength:
    Math.min(before, after) * (before + after) > MAX_STEPS ? MAX_EDITS : Number.POSITIVE_INFINITY,
});

/** The lines two files share at their start and end. */
function sharedEnds(before: readonly string[], after: readonly string[]) {
  const shortest = Math.min(before.length, after.length);
  let start = 0;
  while (start < shortest && before[start] === after[start]) start++;
  let end = 0;
  while (end < shortest - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  return { start, end };
}

/** Part of both files, from its first line in each. */
interface Section {
  from: number;
  to: number;
  before: readonly string[];
  after: readonly string[];
  isLast: boolean;
}

/**
 * The changes in a section, as `structuredPatch` gives them, or `undefined` past the search's limit. With `replace`
 * it doesn't search: one change swaps everything between the lines both sides share.
 */
function sectionHunks(section: Section, replace = false): StructuredPatchHunk[] | undefined {
  const { from, to, before, after, isLast } = section;
  const { start, end } = sharedEnds(before, after);
  if (start === before.length && start === after.length) return [];
  const lead = Math.min(start, CONTEXT);
  const tail = Math.min(end, CONTEXT);
  const old = before.slice(start - lead, before.length - end + tail);
  const next = after.slice(start - lead, after.length - end + tail);
  const text = (lines: readonly string[]) => lines.join("\n") + (isLast && tail === end ? "" : "\n");
  const limit = editLimit(before.length - start - end, after.length - start - end);
  const hunks = replace
    ? [replacing(old, next, lead, tail, isLast && tail === end)]
    : structuredPatch("", "", text(old), text(next), "", "", { context: CONTEXT, ...limit })?.hunks;
  return hunks?.map((hunk) => ({
    ...hunk,
    oldStart: hunk.oldStart + from + start - lead,
    newStart: hunk.newStart + to + start - lead,
  }));
}

/** Every old line between the shared ones removed, and every new one added. */
function replacing(
  before: readonly string[],
  after: readonly string[],
  lead: number,
  shared: number,
  isEnd: boolean,
): StructuredPatchHunk {
  // The text after a file's last line break isn't a line.
  const lines = (list: readonly string[]) => (isEnd && list.at(-1) === "" ? list.slice(0, -1) : list);
  const old = lines(before);
  const next = lines(after);
  const tail = shared > 0 && old.length < before.length ? shared - 1 : shared;
  const signed = (list: readonly string[], sign: string) => list.map((line) => `${sign}${line}`);
  return {
    oldStart: 1,
    oldLines: old.length,
    newStart: 1,
    newLines: next.length,
    lines: [
      ...signed(old.slice(0, lead), " "),
      ...signed(old.slice(lead, old.length - tail), "-"),
      ...signed(next.slice(lead, next.length - tail), "+"),
      ...signed(old.slice(old.length - tail), " "),
    ],
  };
}

/** Matching lines on each side of a cut between sections, more than a change's context, so no change crosses one. */
const MARGIN = CONTEXT + 1;

/**
 * Cuts a section where the search can start over: past each `size` lines, at the next line that appears once in the
 * new file and sits among the same lines in both.
 */
function* cutSection(section: Section, size: number): Generator<Section> {
  const { before, after } = section;
  const places = new Map<string, number>();
  after.forEach((line, j) => {
    places.set(line, places.has(line) ? -1 : j);
  });
  let from = 0;
  let to = 0;
  for (let i = size; i < before.length - MARGIN; i++) {
    const j = places.get(before[i] as string) ?? -1;
    if (j - MARGIN < to) continue;
    let matches = true;
    for (let k = -MARGIN; matches && k < MARGIN; k++) matches = before[i + k] === after[j + k];
    if (!matches) continue;
    yield {
      from: section.from + from,
      to: section.to + to,
      before: before.slice(from, i),
      after: after.slice(to, j),
      isLast: false,
    };
    from = i;
    to = j;
    i += size;
  }
  yield {
    ...section,
    from: section.from + from,
    to: section.to + to,
    before: before.slice(from),
    after: after.slice(to),
  };
}

/** A section's changes, compared in parts of each size in turn until they're small enough to search. */
function divided(section: Section, [size, ...smaller]: readonly number[]): StructuredPatchHunk[] {
  if (size === undefined) return sectionHunks(section, true) ?? [];
  const parts = [...cutSection(section, size)];
  if (parts.length === 1) return divided(section, smaller);
  return parts.flatMap((part) => sectionHunks(part) ?? divided(part, smaller));
}

/**
 * The changes between two files. Files with too many edits to compare at once are compared in sections, which can
 * number the changes another way than a full comparison would, so those are `approximate`.
 */
function hunksBetween(before: string, after: string): { hunks: StructuredPatchHunk[]; approximate: boolean } {
  const whole = { from: 0, to: 0, before: before.split("\n"), after: after.split("\n"), isLast: true };
  const { start, end } = sharedEnds(whole.before, whole.after);
  const limit = editLimit(whole.before.length - start, whole.after.length - start);
  // Lines only added or only removed in one place need no search, though a host's may find several changes there.
  if (
    limit.maxEditLength === MAX_EDITS &&
    Math.min(whole.before.length, whole.after.length) === start + end
  ) {
    return { hunks: sectionHunks(whole) ?? [], approximate: true };
  }
  // Uncut, so its changes are numbered as a host comparing the files itself numbers them.
  const patch = structuredPatch("", "", before, after, "", "", { context: CONTEXT, ...limit });
  if (patch) return { hunks: patch.hunks, approximate: false };
  return { hunks: divided(whole, [1000, 50]), approximate: true };
}

/** `before` and `after` with 3 lines of context, and the unchanged lines around changes folded away. */
function fromFiles(before: string, after: string): Omit<DiffRows, "input"> {
  const { hunks: parsed, approximate } = hunksBetween(before, after);
  const lines = before.split("\n");
  if (lines.at(-1) === "") lines.pop();
  const hunks: DiffHunk[] = [];
  let next = 0;
  let shift = 0;
  const gap = (to: number, key: string, edge: boolean): DiffRow[] => {
    const rows = lines.slice(next, to).map(
      (text, i): DiffRow => ({
        key: `${key}.${i}`,
        kind: "context",
        oldLine: next + i + 1,
        newLine: next + i + 1 + shift,
        text,
      }),
    );
    // A run at either end of the file has context on one side only, so it folds once it's longer than that.
    if (rows.length === 0 || (edge && rows.length <= CONTEXT)) return rows;
    return [collapse(key, rows)];
  };
  parsed.forEach((hunk, i) => {
    const start = hunk.oldStart - 1;
    hunks.push({ offset: 0, gap: gap(start, `g${i}`, i === 0), ...hunkRows(hunk, i) });
    next = start + hunk.oldLines;
    shift += hunk.newLines - hunk.oldLines;
  });
  const end = hunks.length > 0 ? gap(lines.length, "end", true) : [];
  return {
    file: {},
    binary: false,
    approximate,
    hunks,
    end,
    added: total(hunks, "added"),
    removed: total(hunks, "removed"),
  };
}

/**
 * The changes of one file, from a unified `patch` or from `before` and `after`. Pass the last result as
 * `previous`: the same input returns it, and a patch that continues it parses only from its last hunk.
 */
export function diffRows(input: DiffRowsInput, previous?: DiffRows): DiffRows {
  if (
    previous &&
    previous.input.patch === input.patch &&
    previous.input.hunks === input.hunks &&
    previous.input.before === input.before &&
    previous.input.after === input.after
  ) {
    return previous;
  }
  if (input.patch !== undefined) return withText({ input, ...fromPatch(input.patch, previous) });
  if (input.hunks !== undefined) {
    const hunks = input.hunks.map((hunk, offset) => {
      const known = previous?.hunks[offset];
      return known && previous?.input.hunks?.[offset] === hunk
        ? known
        : { offset, gap: [], ...hunkRows(hunk, offset) };
    });
    return withText({
      input,
      file: {},
      binary: false,
      approximate: false,
      hunks,
      end: [],
      added: total(hunks, "added"),
      removed: total(hunks, "removed"),
    });
  }
  if (input.before === undefined && input.after === undefined) {
    return { input, file: {}, binary: true, approximate: false, hunks: [], end: [], added: 0, removed: 0 };
  }
  return { input, ...fromFiles(input.before ?? "", input.after ?? "") };
}

/** The line after a change on one side: a change that adds or removes nothing there sits after its start line. */
const after = (start: number, count: number) => (count === 0 ? start + 1 : start + count);

/**
 * A patch's changes with the unchanged lines between and after them taken from the file's full text, folded as
 * `before` and `after` fold them. Text that doesn't hold the lines the changes number leaves the changes as they are.
 */
function withText(rows: DiffRows): DiffRows {
  const { before, after: text = before } = rows.input;
  if (text === undefined || rows.binary || rows.hunks.length === 0) return rows;
  const onNew = rows.input.after !== undefined;
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  let oldNext = 1;
  let newNext = 1;
  const run = (count: number, key: string, edge: boolean): DiffRow[] | undefined => {
    const shown: DiffRow[] = [];
    for (let i = 0; i < count; i++) {
      const line = lines[(onNew ? newNext : oldNext) + i - 1];
      if (line === undefined) return undefined;
      shown.push({
        key: `${key}.${i}`,
        kind: "context",
        oldLine: oldNext + i,
        newLine: newNext + i,
        text: line,
      });
    }
    return shown.length === 0 || (edge && shown.length <= CONTEXT) ? shown : [collapse(key, shown)];
  };
  const hunks: DiffHunk[] = [];
  for (const [i, hunk] of rows.hunks.entries()) {
    if (!hunk.span) return rows;
    const { oldStart, oldLines, newStart, newLines } = hunk.span;
    const count = (newLines === 0 ? newStart : newStart - 1) - newNext + 1;
    if (count < 0 || count !== (oldLines === 0 ? oldStart : oldStart - 1) - oldNext + 1) return rows;
    const gap = run(count, `g${i}`, i === 0);
    if (!gap) return rows;
    hunks.push(gap.length === 0 && hunk.gap.length === 0 ? hunk : { ...hunk, gap });
    oldNext = after(oldStart, oldLines);
    newNext = after(newStart, newLines);
  }
  const end = run(lines.length - (onNew ? newNext : oldNext) + 1, "end", true);
  if (!end) return rows;
  return { ...rows, hunks, end };
}

const fileCache = new WeakMap<DiffFile, DiffRows>();

/** A file's rows, read once however many components show it. */
export function fileRows(file: DiffFile, previous?: DiffRows): DiffRows {
  const { patch, hunks, before, after } = file;
  const rows = diffRows({ patch, hunks, before, after }, fileCache.get(file) ?? previous);
  fileCache.set(file, rows);
  return rows;
}

/** A run of a line to render: its text, its color from the highlighter, and whether it's a changed word. */
export interface DiffPiece {
  text: string;
  color?: string;
  fontStyle?: "italic" | "bold";
  changed: boolean;
}

/** Splits a line's highlighter tokens at its changed words, so both show. Without tokens the line is plain. */
export function diffPieces(
  text: string,
  tokens: readonly Token[] | undefined,
  words: readonly DiffWord[] | undefined,
): DiffPiece[] {
  const runs = tokens?.length ? tokens : [{ content: text }];
  const marks = words?.length ? words : [{ text, changed: false }];
  const pieces: DiffPiece[] = [];
  let t = 0;
  let w = 0;
  let inToken = 0;
  let inWord = 0;
  while (t < runs.length && w < marks.length) {
    const token = runs[t] as Token;
    const word = marks[w] as DiffWord;
    const length = Math.min(token.content.length - inToken, word.text.length - inWord);
    if (length > 0) {
      pieces.push({
        text: token.content.slice(inToken, inToken + length),
        ...(token.color && { color: token.color }),
        ...(token.fontStyle && { fontStyle: token.fontStyle }),
        changed: word.changed,
      });
    }
    inToken += length;
    inWord += length;
    if (inToken >= token.content.length) {
      t++;
      inToken = 0;
    }
    if (inWord >= word.text.length) {
      w++;
      inWord = 0;
    }
  }
  return pieces;
}

/** Splits highlighter tokens into lines. */
export function tokenLines(tokens: readonly Token[]): Token[][] {
  const lines: Token[][] = [[]];
  for (const token of tokens) {
    token.content.split("\n").forEach((content, index) => {
      if (index > 0) lines.push([]);
      if (content) lines[lines.length - 1]?.push({ ...token, content });
    });
  }
  return lines;
}
