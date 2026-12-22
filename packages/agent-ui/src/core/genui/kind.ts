import { kindCatalog } from "./kind-catalog.js";
import type { BlockReaderContext } from "./tree.js";

// The agent's data is checked against the Kind catalog's schema before it reaches Table or Facts, so a malformed
// item is that block's error, never a throw inside it. Only types come from the blocks, which load when one shows.

/** A Kind block's props, as its block takes them. */
export type KindTableBlock = {
  caption: string | undefined;
  columns: {
    key: string;
    label: string;
    type: "text" | "number" | "date" | "link";
    format?: {
      style?: "decimal" | "percent" | "currency";
      currency?: string;
      maximumFractionDigits?: number;
    };
  }[];
  rows: Record<string, string | number | { text: string; href: string } | null>[];
};
export type KindFactsBlock = { items: { label: string; value: string; hint?: string }[]; columns: 1 | 2 };

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const TYPES = ["text", "number", "date", "link"] as const;
const STYLES = ["decimal", "percent", "currency"] as const;

const list = (value: unknown, what: string): unknown[] => {
  // A path bound to data that hasn't arrived reads as an empty list, as a bound value renders empty.
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(`${what} must be a list`);
  return value;
};

function format(value: unknown): KindTableBlock["columns"][number]["format"] {
  if (!isObject(value)) return undefined;
  const style = STYLES.find((each) => each === value.style);
  const digits = value.maximumFractionDigits;
  return {
    ...(style && { style }),
    ...(typeof value.currency === "string" &&
      /^[A-Za-z]{3}$/.test(value.currency) && { currency: value.currency }),
    ...(Number.isInteger(digits) &&
      (digits as number) >= 0 &&
      (digits as number) <= 20 && {
        maximumFractionDigits: digits as number,
      }),
  };
}

function cell(value: unknown, at: string): KindTableBlock["rows"][number][string] {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || (typeof value === "number" && Number.isFinite(value))) return value;
  if (isObject(value) && typeof value.text === "string" && typeof value.href === "string")
    return { text: value.text, href: value.href };
  throw new Error(`${at} must be text, a number, a link or null`);
}

// A link the URL policy blocks keeps its text; an empty `href` is one Table doesn't link.
function link(value: KindTableBlock["rows"][number][string], urlCheck: BlockReaderContext["urlCheck"]) {
  if (typeof value === "string") {
    const href = urlCheck(value, "navigation");
    return href === value ? value : { text: value, href: href ?? "" };
  }
  if (value === null || typeof value === "number") return value;
  return { text: value.text, href: urlCheck(value.href, "navigation") ?? "" };
}

export const kindReaders = {
  Table: (props: Json, { urlCheck }: BlockReaderContext): KindTableBlock => {
    const columns = list(props.columns, "columns").map((column, index) => {
      if (!isObject(column) || typeof column.key !== "string" || typeof column.label !== "string")
        throw new Error(`Column ${index + 1} needs a key and a label`);
      const type = TYPES.find((each) => each === column.type) ?? "text";
      const style = type === "number" ? format(column.format) : undefined;
      return { key: column.key, label: column.label, type, ...(style && { format: style }) };
    });
    const keys = new Set(columns.map((column) => column.key));
    if (keys.size !== columns.length) throw new Error("Two columns share a key");
    const rows = list(props.rows, "rows").map((row, index) => {
      if (!isObject(row)) throw new Error(`Row ${index + 1} must be an object`);
      const out: KindTableBlock["rows"][number] = {};
      for (const { key, type } of columns) {
        const value = cell(Object.hasOwn(row, key) ? row[key] : null, `Row ${index + 1}'s ${key}`);
        out[key] = type === "link" ? link(value, urlCheck) : value;
      }
      return out;
    });
    return {
      caption: typeof props.caption === "string" && props.caption ? props.caption : undefined,
      columns,
      rows,
    };
  },
  Facts: (props: Json): KindFactsBlock => ({
    items: list(props.items, "items").map((item, index) => {
      if (!isObject(item) || typeof item.label !== "string" || typeof item.value !== "string")
        throw new Error(`Fact ${index + 1} needs a label and a value`);
      return {
        label: item.label,
        value: item.value,
        ...(typeof item.hint === "string" && item.hint && { hint: item.hint }),
      };
    }),
    columns: props.columns === 2 ? 2 : 1,
  }),
};

export { kindCatalog };
