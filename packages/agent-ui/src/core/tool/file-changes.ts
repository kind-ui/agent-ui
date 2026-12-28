/** A file a tool call changed, as the `"file-change"` result kind reads it. */
export type ToolFileChange = {
  path: string;
  /** Lines added. Counted from `diff` when left out. */
  added?: number;
  /** Lines removed. Counted from `diff` when left out. */
  removed?: number;
  /** A unified diff, shown under the path. */
  diff?: string;
};

/** One changed file, ready to draw. */
export type ToolFileChangeRow = {
  path: string;
  /** "+12", or empty when nothing was added. */
  added: string;
  /** "−3", or empty when nothing was removed. */
  removed: string;
  /** The counts in words, like "12 lines added, 3 lines removed", for assistive technology. */
  summary: string;
  /** The diff, or empty without one. */
  diff: string;
  /** The diff's code block name, like "auth.ts diff". */
  diffLabel: string;
};

const count = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined;

const lines = (n: number, what: string) => `${n} ${n === 1 ? "line" : "lines"} ${what}`;

const rowOf = (change: unknown): ToolFileChangeRow | undefined => {
  if (typeof change !== "object" || change === null) return undefined;
  const { path, added, removed, diff } = change as Record<string, unknown>;
  if (typeof path !== "string" || path === "") return undefined;
  const text = typeof diff === "string" ? diff : "";
  let plus = count(added);
  let minus = count(removed);
  if (text && (plus === undefined || minus === undefined)) {
    let a = 0;
    let r = 0;
    for (const line of text.split("\n")) {
      if (line.startsWith("+") && !line.startsWith("+++")) a++;
      else if (line.startsWith("-") && !line.startsWith("---")) r++;
    }
    plus ??= a;
    minus ??= r;
  }
  const words = [plus ? lines(plus, "added") : "", minus ? lines(minus, "removed") : ""];
  return {
    path,
    added: plus ? `+${plus}` : "",
    removed: minus ? `\u2212${minus}` : "",
    summary: words.filter(Boolean).join(", "),
    diff: text,
    diffLabel: `${path} diff`,
  };
};

const rows = new WeakMap<object, readonly ToolFileChangeRow[]>();

/**
 * Reads a `ToolFileChange` or a list of them into rows, or `undefined` when the value isn't one, so a Tool can fall
 * back to its usual output. The same value gives the same rows.
 */
export function toolFileChanges(value: unknown): readonly ToolFileChangeRow[] | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const cached = rows.get(value);
  if (cached) return cached;
  const list: unknown[] = Array.isArray(value) ? value : [value];
  const read = list.map(rowOf);
  if (read.length === 0 || read.some((row) => row === undefined)) return undefined;
  const result = read as ToolFileChangeRow[];
  rows.set(value, result);
  return result;
}

/** The result kind Tool draws as file changes when no renderer is given for it. */
export const TOOL_FILE_CHANGE = "file-change";
