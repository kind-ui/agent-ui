import type { Token } from "../code-block/code-block.js";
import { WORDS } from "../words.js";
import {
  collapse,
  type DiffBlock,
  type DiffPiece,
  type DiffRow,
  type DiffRows,
  diffBlocks,
  diffPieces,
  LONG_LINE,
  pairedWords,
  pairingCost,
  pairsOf,
  rowsIgnoringSpace,
  unfolded,
} from "./rows.js";

/** How a Diff shows its lines. */
export interface DiffView {
  /**
   * `"split"` shows the old file beside the new one, its lines wrapped. A Diff narrower than
   * `--kind-diff-split-width` stays unified.
   * @default "unified"
   */
  layout?: "unified" | "split";
  /** Wraps long lines instead of scrolling sideways. @default false */
  wrap?: boolean;
  /** Shows lines that changed only in spacing as unchanged. @default false */
  ignoreWhitespace?: boolean;
}

// One object for each view, since a host may pass a new one on every render.
const views = new Map<string, Required<DiffView>>();
/** A view with its defaults filled in. */
export const diffView = ({
  layout = "unified",
  wrap = false,
  ignoreWhitespace = false,
}: DiffView = {}): Required<DiffView> => {
  const id = `${layout} ${wrap} ${ignoreWhitespace}`;
  const view = views.get(id) ?? { layout, wrap, ignoreWhitespace };
  views.set(id, view);
  return view;
};

/** A line, a change's header, in the split layout a pair of lines side by side, a comment thread, or the composer. */
export interface DiffTableRow {
  key: string;
  kind: "line" | "change" | "pair" | "thread" | "composer";
}

/** A line a comment can sit on: its number in the old or the new file. */
export interface DiffAnchor {
  side: "old" | "new";
  line: number;
}

/** A line as its parts show it. In the split layout each side of a pair is one. */
export interface DiffLineView {
  /** `"empty"` is the side of a pair with no line. */
  kind: DiffRow["kind"] | "empty";
  /** The pair's side it's on, in the split layout. */
  side: "old" | "new" | undefined;
  /** The row's key in the file's rows, for `expand`. */
  row: string;
  /** `undefined` where the side has no line, or the file shows no line numbers. */
  oldLine: number | undefined;
  newLine: number | undefined;
  /** The code, without its sign. */
  text: string;
  pieces: readonly DiffPiece[];
  /** Visually hidden words before the line: "Added:", "Removed:", "Undone, added:"; "blank" for an empty line. */
  prefix: string;
  /** Whether the line's change was undone: it dims in place. */
  undone: boolean;
  /** A collapsed run's "Show 12 lines". */
  show: string;
  /** Where a collapsed run is, for its name: "unchanged lines after change 2". */
  where: string;
  /** A collapsed run's lines, hidden until find in page matches one. */
  hiddenText: string;
  /** Where a comment on the line sits: the new file's line, else the old file's. `undefined` without numbers. */
  anchor: DiffAnchor | undefined;
  /** Whether it's in the lines a comment is being written on. */
  selected: boolean;
}

/** A row of a file's table before it's drawn. */
export interface TableEntry extends DiffTableRow {
  /** The change the row belongs to. */
  change?: number;
  /** A line, or the two sides of a pair. */
  row?: DiffRow | undefined;
  old?: DiffRow | undefined;
  new?: DiffRow | undefined;
  block?: DiffBlock | undefined;
  /** Whether the two sides only share a position, so their words compare with each other rather than by the block. */
  byPosition?: boolean;
  where: string;
  /** A thread's or the composer's estimated height, until it's measured. */
  size?: number;
}

export interface FileTable {
  entries: readonly TableEntry[];
  /** The longest line's characters, which sizes the code column while only some rows are drawn. */
  columns: number;
}

export interface TableOptions {
  layout: "unified" | "split";
  ignoreWhitespace: boolean;
  isExpanded: (row: string) => boolean;
  /** Whether each change needs its header, for its own Keep and Undo, even one that only changes spacing. */
  perChange: boolean;
}

/** Line comparisons a file's split layout may take to pair its lines, about half a second at worst. */
const PAIRING_BUDGET = 5000;

/** A block's rows by position. */
function* rowsByPosition({ removed, added }: DiffBlock) {
  for (let i = 0; i < Math.max(removed.length, added.length); i++) yield { old: removed[i], new: added[i] };
}

/** A block's rows in the split layout: an edited line beside its edit, and the lines between edits by position. */
function* splitRows({ removed, added }: DiffBlock, pairs: ReadonlyMap<DiffRow, DiffRow>) {
  let start = 0;
  let next = 0;
  for (const [i, old] of removed.entries()) {
    const edit = pairs.get(old);
    if (!edit) continue;
    const end = added.indexOf(edit, next);
    yield* rowsByPosition({ removed: removed.slice(start, i), added: added.slice(next, end) });
    yield { old, new: edit };
    start = i + 1;
    next = end + 1;
  }
  yield* rowsByPosition({ removed: removed.slice(start), added: added.slice(next) });
}

const TAB_SIZE = 2;

const columnsOf = (text: string) => {
  let columns = text.length;
  for (let at = text.indexOf("\t"); at > -1; at = text.indexOf("\t", at + 1)) columns += TAB_SIZE - 1;
  return columns;
};

/** Whether whitespace ignored leaves the change nothing. */
export const isSpacingOnly = (rows: readonly DiffRow[]) =>
  rows.every((row) => row.kind !== "add" && row.kind !== "remove");

/** Every row of a file's table, in order. */
export function fileTable(path: string, rows: DiffRows, options: TableOptions): FileTable {
  const { layout, ignoreWhitespace, isExpanded, perChange } = options;
  const { hunks } = rows;
  const entries: TableEntry[] = [];
  let columns = 0;
  let budget = PAIRING_BUDGET;

  const add = (source: readonly DiffRow[], where: string, change?: number) => {
    const blocks = diffBlocks(source);
    let paired: DiffBlock | undefined;
    for (const row of source) {
      if (row.lines && isExpanded(row.key)) {
        add(row.lines, where, change);
        continue;
      }
      columns = Math.max(columns, columnsOf(row.text));
      const block = blocks.get(row);
      const shared = { where, ...(change !== undefined && { change }), ...(block && { block }) };
      if (layout === "unified" || row.lines) {
        entries.push({ key: `${path}#${row.key}`, kind: "line", row, ...shared });
      } else if (!block) {
        entries.push({
          key: `${path}#${row.key}`,
          kind: "pair",
          old: row.before ?? row,
          new: row,
          ...shared,
        });
      } else if (block !== paired) {
        paired = block;
        const cost = pairingCost(block);
        const byPosition = cost > budget;
        if (!byPosition) budget -= cost;
        for (const sides of byPosition ? rowsByPosition(block) : splitRows(block, pairsOf(block).added)) {
          const key = `${path}#${(sides.old ?? sides.new)?.key}`;
          entries.push({ key, kind: "pair", ...sides, ...shared, byPosition });
        }
      }
    }
  };

  // Changes that only move spacing, folded with the unchanged lines around them into one run.
  let spacing: DiffRow[] = [];
  let spacingStart = 0;
  const unchanged = (gap: readonly DiffRow[], next: number) => {
    const where = next === 0 ? "unchanged lines before change 1" : `unchanged lines after change ${next}`;
    if (spacing.length === 0) add(gap, where);
    else {
      const run = collapse(`s${spacingStart}`, [...spacing, ...unfolded(gap)]);
      add([run], `lines with only spacing changed, from change ${spacingStart + 1}`);
    }
    spacing = [];
  };

  hunks.forEach((hunk, index) => {
    const changed = ignoreWhitespace ? rowsIgnoringSpace(hunk) : hunk.rows;
    if (!perChange && ignoreWhitespace && isSpacingOnly(changed)) {
      if (spacing.length === 0) spacingStart = index;
      spacing = spacing.concat(unfolded(hunk.gap), unfolded(changed));
      return;
    }
    unchanged(hunk.gap, index);
    if (hunks.length > 1)
      entries.push({ key: `${path}#h${index}`, kind: "change", change: index, where: "" });
    add(changed, `unchanged lines in change ${index + 1}`, index);
  });
  unchanged(rows.end, hunks.length);
  return { entries, columns };
}

/** Whether an entry shows the line with this key, on either side or in a folded run. */
export const holdsRow = ({ row, old, new: next }: TableEntry, key: string): boolean =>
  [row, old, next].some(
    (each) => each?.key === key || each?.before?.key === key || each?.lines?.some((line) => line.key === key),
  );

const plural = (count: number) => `${count.toLocaleString("en-US")} ${count === 1 ? "line" : "lines"}`;

const prefixOf = (row: DiffRow, undone: boolean) => {
  const blank = row.text === "" ? " blank" : "";
  if (row.kind === "add") return `${undone ? "Undone, added" : "Added"}:${blank}`;
  if (row.kind === "remove") return `${undone ? "Undone, removed" : "Removed"}:${blank}`;
  if (undone) return `${WORDS.undone}:${blank}`;
  return blank.trim();
};

const EMPTY: DiffLineView = {
  kind: "empty",
  side: undefined,
  row: "",
  oldLine: undefined,
  newLine: undefined,
  text: "",
  pieces: [],
  prefix: "",
  undone: false,
  show: "",
  where: "",
  hiddenText: "",
  anchor: undefined,
  selected: false,
};

const textOf = (row: DiffRow): string => (row.lines ?? []).map((line) => line.text).join("\n");

export interface LineOptions {
  numbers: boolean;
  ignoreWhitespace: boolean;
  isUndone: (change: number) => boolean;
  /** The highlighter's tokens for a line, once it has some. */
  tokens: (row: DiffRow) => readonly Token[] | undefined;
}

/** The views of an entry's lines, by key: one for a line, `<key>|old` and `<key>|new` for a pair. */
export function entryLines(entry: TableEntry, options: LineOptions): [key: string, view: DiffLineView][] {
  const { numbers, ignoreWhitespace } = options;
  const beside =
    entry.byPosition && entry.old && entry.new ? pairedWords(entry.old.text, entry.new.text) : undefined;
  const view = (row: DiffRow | undefined, side?: "old" | "new"): DiffLineView => {
    if (!row) return { ...EMPTY, side };
    if (row.lines) {
      return {
        ...EMPTY,
        kind: "collapsed",
        row: row.key,
        show: `Show ${plural(row.lines.length)}`,
        where: entry.where,
        hiddenText: textOf(row),
      };
    }
    // The old side of a line that changed only in spacing is that old line, which reads as unchanged too.
    const kind = side && entry.old !== entry.new && !entry.block ? "context" : row.kind;
    const undone = entry.change !== undefined && options.isUndone(entry.change);
    let words = entry.byPosition
      ? beside?.[side === "old" ? "before" : "after"]
      : entry.block && pairsOf(entry.block).words.get(row);
    if (ignoreWhitespace) {
      words = words?.map((word) => (word.text.trim() === "" ? { ...word, changed: false } : word));
    }
    const oldLine = numbers && side !== "new" ? row.oldLine : undefined;
    const newLine = numbers && side !== "old" ? row.newLine : undefined;
    return {
      ...EMPTY,
      kind,
      side,
      row: row.key,
      oldLine,
      newLine,
      text: row.text,
      pieces: diffPieces(row.text, row.text.length > LONG_LINE ? undefined : options.tokens(row), words),
      prefix: prefixOf({ ...row, kind }, undone),
      undone,
      anchor:
        newLine !== undefined && row.kind !== "remove"
          ? { side: "new", line: newLine }
          : oldLine !== undefined
            ? { side: "old", line: oldLine }
            : undefined,
    };
  };
  if (entry.kind !== "line" && entry.kind !== "pair") return [];
  if (entry.kind === "line") return [[entry.key, view(entry.row)]];
  return [
    [`${entry.key}|old`, view(entry.old, "old")],
    [`${entry.key}|new`, view(entry.new, "new")],
  ];
}

/** What find in page searches in a row that isn't drawn. */
export const entryText = (entry: TableEntry): string | readonly string[] => {
  if (entry.kind === "pair") {
    return entry.old === entry.new ? (entry.new?.text ?? "") : [entry.old?.text ?? "", entry.new?.text ?? ""];
  }
  return entry.row?.lines ? entry.row.lines.map((line) => line.text) : (entry.row?.text ?? "");
};

/** The lines a comment can sit on in an entry: a line of the old file, of the new one, or of both when unchanged. */
export function* entryAnchors(entry: TableEntry): Generator<DiffAnchor> {
  const old = entry.kind === "pair" ? entry.old : entry.row;
  const next = entry.kind === "pair" ? entry.new : entry.row;
  if (old?.oldLine !== undefined && old.kind !== "add" && !old.lines)
    yield { side: "old", line: old.oldLine };
  if (next?.newLine !== undefined && next.kind !== "remove" && !next.lines)
    yield { side: "new", line: next.newLine };
}
