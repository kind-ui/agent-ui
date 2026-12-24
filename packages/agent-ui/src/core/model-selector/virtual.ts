import type { VirtualItem } from "@ui-sdk/core";
import { fuzzyScore } from "@ui-sdk/core/text-match";
import type { PickerRow, PickerSection } from "../picker/pages.js";

/** Above this many models, only the rows near view render. */
export const VIRTUAL_THRESHOLD = 100;

/** The section label's and footer separator's heights in picker.css, and a row's until the list reads its own. */
export const ROW_HEIGHT = 44;
export const LABEL_HEIGHT = 28;
export const SEPARATOR_HEIGHT = 9;
const FIRST_ROWS = 10;

/** A line of the virtual list. `position` is a row's place among the rows, which Command counts them by. */
export type VirtualEntry =
  | { kind: "label"; key: string; label: string; section: number }
  | { kind: "row"; key: string; row: PickerRow; section: number; position: number }
  | { kind: "separator"; key: string; section: number };

/** The lines in view, by the section that holds them, each with where it starts. */
export type VirtualSection = {
  key: string;
  /** Names the section's group, `undefined` for the footer. */
  label: string | undefined;
  /** Where its label starts, while it's in view. */
  labelStart: number | undefined;
  /** Where the line above the footer starts, while it's in view. */
  separatorStart: number | undefined;
  rows: { row: PickerRow; start: number; position: number }[];
};

// Command's own fuzzy score for a data command, whose keywords count a little less than its label.
const score = ({ option }: PickerRow, query: string) =>
  Math.max(
    fuzzyScore(option.label, query),
    ...(option.keywords ?? []).map((keyword) => fuzzyScore(keyword, query) * 0.95),
  );

/** A search keeps the rows it scores, best first, and the sections by their best row, as Command ranks data commands. */
export function rankedSections(sections: PickerSection[], query: string): PickerSection[] {
  if (!query) return sections;
  return sections
    .map((section) => {
      const scored = section.rows
        .map((row) => ({ row, score: score(row, query) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score);
      return { ...section, rows: scored.map((entry) => entry.row), best: scored[0]?.score ?? 0 };
    })
    .filter((section) => section.rows.length)
    .sort((a, b) => Number(a.footer) - Number(b.footer) || b.best - a.best);
}

export function virtualEntries(sections: PickerSection[]): VirtualEntry[] {
  const entries: VirtualEntry[] = [];
  let position = 0;
  sections.forEach(({ label, footer, rows }, section) => {
    if (footer && entries.length) entries.push({ kind: "separator", key: "separator", section });
    else if (label !== undefined) entries.push({ kind: "label", key: `label:${label}`, label, section });
    for (const row of rows)
      entries.push({ kind: "row", key: row.option.value, row, section, position: position++ });
  });
  return entries;
}

export const entryHeight = (entry: VirtualEntry | undefined, rowHeight: number) =>
  entry?.kind === "label" ? LABEL_HEIGHT : entry?.kind === "separator" ? SEPARATOR_HEIGHT : rowHeight;

/**
 * The first lines, placed by their heights, until the virtualizer reads the scroller: the list then paints rows at
 * once, and `ui-command` on Web Components never finds its list empty, which it would fill with every item itself.
 */
export function firstItems(entries: VirtualEntry[], rowHeight: number): VirtualItem[] {
  let start = 0;
  return entries.slice(0, FIRST_ROWS).map((entry, index) => {
    const size = entryHeight(entry, rowHeight);
    const item = { index, key: entry.key, start, size };
    start += size;
    return item;
  });
}

export function virtualSections(entries: VirtualEntry[], items: VirtualItem[]): VirtualSection[] {
  const sections = new Map<number, VirtualSection>();
  const labels = new Map(
    entries.flatMap((entry) => (entry.kind === "label" ? [[entry.section, entry.label]] : [])),
  );
  for (const { index, start } of items) {
    const entry = entries[index];
    if (!entry) continue;
    let section = sections.get(entry.section);
    if (!section) {
      const label = labels.get(entry.section);
      section = {
        key: label ?? `section:${entry.section}`,
        label,
        labelStart: undefined,
        separatorStart: undefined,
        rows: [],
      };
      sections.set(entry.section, section);
    }
    if (entry.kind === "label") section.labelStart = start;
    else if (entry.kind === "separator") section.separatorStart = start;
    else section.rows.push({ row: entry.row, start, position: entry.position });
  }
  return [...sections.values()];
}
