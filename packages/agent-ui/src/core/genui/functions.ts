import { ExpressionParser } from "@a2ui/web_core/expressions";
import { GenuiError } from "./errors.js";

// The basic catalog's 14 functions and the system `@index` (A2UI v1.0 "Basic Component Catalog", "Functions"),
// following `catalogs/basic/v1/basic_catalog_implementation_guide.md`. Arguments arrive resolved; the coercion
// rules are the spec's ("`DynamicBoolean` and `CheckRule` Coercion", "Type conversion").

export type ValidationResult = {
  valid: boolean;
  code?: string;
  message?: string;
  severity?: "error" | "warning" | "info";
};

/** What a function can reach of the scope it's called in. */
export interface FunctionScope {
  /** Resolves a dynamic value in the caller's scope; `formatString` uses it for its `${…}` parts. */
  resolve(value: unknown): unknown;
  /** The innermost template's index, or `undefined` outside a template. */
  readonly index: number | undefined;
  /** Whether a person's gesture started this call. */
  readonly userActivated: boolean;
  /** Opens a URL that passed the URL policy, for `openUrl`. */
  openUrl?(url: string): void;
}

/** Thrown by a function whose code is still loading; whatever evaluated it waits for `loading` and runs again. */
export class Pending {
  constructor(readonly loading: Promise<void>) {}
}

let dialect: typeof import("./regex.js") | undefined;
let dialectLoad: Promise<void> | undefined;
/** Loads the regex dialect `regex` checks patterns with. A failed load is tried again on the next use. */
export const loadRegex = () =>
  (dialectLoad ??= import("./regex.js").then(
    (module) => {
      dialect = module;
    },
    (error) => {
      dialectLoad = undefined;
      throw error;
    },
  ));

export type GenuiFunction = (args: Record<string, unknown>, scope: FunctionScope) => unknown;

const failed = (message: string) => new GenuiError("ExpressionError", message);

/** `null` and `undefined` become `""`, objects and arrays JSON, and anything else its standard string. */
export const toText = (value: unknown): string =>
  value === null || value === undefined
    ? ""
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value);

/** A `DynamicBoolean`'s value: booleans as they are, a `ValidationResult` its `valid`, `"true"` in any case. */
export function toBoolean(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value.toLowerCase() === "true";
  if (typeof value === "number") return value !== 0;
  return typeof value === "object" && value !== null && typeof (value as ValidationResult).valid === "boolean"
    ? (value as ValidationResult).valid
    : false;
}

const DECIMAL = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

/** A number, a boolean as 1 or 0, or a decimal string; anything else is `NaN`. */
export function toNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  const text = typeof value === "string" ? value.trim() : "";
  return DECIMAL.test(text) ? Number(text) : Number.NaN;
}

const result = (valid: boolean, message: string, extra?: Omit<ValidationResult, "valid" | "message">) =>
  valid ? { valid } : { valid, ...extra, message };

const bound = (value: unknown) => (typeof value === "number" && !Number.isNaN(value) ? value : undefined);

function range(size: number, args: Record<string, unknown>, what: string): ValidationResult {
  const min = bound(args.min);
  const max = bound(args.max);
  if (min !== undefined && size < min) return result(false, `Minimum ${what} is ${min}.`);
  if (max !== undefined && size > max) return result(false, `Maximum ${what} is ${max}.`);
  return { valid: true };
}

const EMAIL = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const logic = (name: string, every: boolean) => (args: Record<string, unknown>) => {
  const values = args.values;
  if (!Array.isArray(values) || values.length < 2) throw failed(`${name} requires at least 2 values`);
  return every ? values.every(toBoolean) : values.some(toBoolean);
};

const LOCALE = "en-US";
const formatters = new Map<string, Intl.NumberFormat>();
const numberFormat = (options: Intl.NumberFormatOptions) => {
  const key = JSON.stringify(options);
  let format = formatters.get(key);
  if (!format) {
    format = new Intl.NumberFormat(LOCALE, options);
    formatters.set(key, format);
  }
  return format;
};

const digits = (args: Record<string, unknown>, fallback?: number) => {
  const decimals = args.decimals === undefined ? fallback : toNumber(args.decimals);
  return {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: args.grouping === undefined ? undefined : toBoolean(args.grouping),
  };
};

/** A finite number from a formatter's value, or `undefined` for an empty result. */
const finite = (value: unknown) => {
  const number = toNumber(value);
  return Number.isFinite(number) ? number : undefined;
};

const WRITTEN = /^([+-]?\d{4,6})-(\d{2})-(\d{2})(?:[T ](\d{2})(?::(\d{2})(?::(\d{2}))?)?)?/;
const OFFSET = /([+-])(\d{2}):?(\d{2})$/;
// Quoted text is literal, and `''` is an apostrophe, as in Unicode date patterns (UTS #35).
const DATE_TOKENS = /'(?:[^']|'')*'?|yyyy|yy|MMMM|MMM|MM|M|EEEE|E|dd|d|HH|H|hh|h|mm|ss|a/g;

const names = (options: Intl.DateTimeFormatOptions, count: number, at: (i: number) => Date) => {
  const format = new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: "UTC" });
  return Array.from({ length: count }, (_, i) => format.format(at(i)));
};
let dateNames: Record<string, string[]> | undefined;

// A timestamp's wall-clock fields as written, shifted so UTC getters read them; `undefined` when a field rolls
// over, as `2026-02-30` would.
function wallClock(value: string): { shifted: Date; instant: Date } | undefined {
  const offset = OFFSET.exec(value);
  const instant = new Date(offset || value.endsWith("Z") ? value : `${value}Z`);
  if (Number.isNaN(instant.getTime())) return undefined;
  const minutes = offset ? (offset[1] === "-" ? -1 : 1) * (Number(offset[2]) * 60 + Number(offset[3])) : 0;
  const shifted = new Date(instant.getTime() + minutes * 60_000);
  const written = WRITTEN.exec(value);
  if (!written) return undefined;
  const fields = [
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
    shifted.getUTCHours(),
    shifted.getUTCMinutes(),
    shifted.getUTCSeconds(),
  ];
  return fields.every((field, i) => written[i + 1] === undefined || Number(written[i + 1]) === field)
    ? { shifted, instant }
    : undefined;
}

function formatDate(args: Record<string, unknown>): string {
  const parsed = args.value ? wallClock(toText(args.value)) : undefined;
  if (!parsed) return "";
  const pattern = toText(args.format) || "yyyy-MM-dd";
  if (pattern === "ISO") return parsed.instant.toISOString();
  dateNames ??= {
    MMMM: names({ month: "long" }, 12, (i) => new Date(Date.UTC(2021, i, 15))),
    MMM: names({ month: "short" }, 12, (i) => new Date(Date.UTC(2021, i, 15))),
    EEEE: names({ weekday: "long" }, 7, (i) => new Date(Date.UTC(2021, 2, 1 + i))),
    E: names({ weekday: "short" }, 7, (i) => new Date(Date.UTC(2021, 2, 1 + i))),
  };
  const date = parsed.shifted;
  const hours = date.getUTCHours();
  const two = (value: number) => String(value).padStart(2, "0");
  const weekday = (date.getUTCDay() + 6) % 7;
  const tokens: Record<string, () => string> = {
    yyyy: () => String(date.getUTCFullYear()),
    yy: () => String(date.getUTCFullYear()).slice(-2),
    MMMM: () => dateNames?.MMMM?.[date.getUTCMonth()] as string,
    MMM: () => dateNames?.MMM?.[date.getUTCMonth()] as string,
    MM: () => two(date.getUTCMonth() + 1),
    M: () => String(date.getUTCMonth() + 1),
    EEEE: () => dateNames?.EEEE?.[weekday] as string,
    E: () => dateNames?.E?.[weekday] as string,
    dd: () => two(date.getUTCDate()),
    d: () => String(date.getUTCDate()),
    HH: () => two(hours),
    H: () => String(hours),
    hh: () => two(hours % 12 || 12),
    h: () => String(hours % 12 || 12),
    mm: () => two(date.getUTCMinutes()),
    ss: () => two(date.getUTCSeconds()),
    a: () => (hours < 12 ? "AM" : "PM"),
  };
  return pattern.replace(DATE_TOKENS, (token) => {
    if (!token.startsWith("'")) return (tokens[token] as () => string)();
    if (token === "''") return "'";
    return token.slice(1, token.length > 1 && token.endsWith("'") ? -1 : undefined).replaceAll("''", "'");
  });
}

const plurals = new Intl.PluralRules(LOCALE);
const parser = new ExpressionParser();

// The parser writes `{path}` and `{call, args}`; the wire spells them `@path` and `@call`.
function wire(part: unknown): unknown {
  if (typeof part !== "object" || part === null) return part;
  const { path, call, args } = part as { path?: unknown; call?: unknown; args?: Record<string, unknown> };
  if (typeof path === "string") return { "@path": path };
  if (typeof call !== "string") return part;
  return {
    "@call": call,
    args: Object.fromEntries(Object.entries(args ?? {}).map(([key, value]) => [key, wire(value)])),
  };
}

/** The functions every surface has, by name. `@index` is the system one and belongs to no catalog. */
export const basicFunctions: Record<string, GenuiFunction> = {
  "@index": (args, scope) => {
    if (scope.index === undefined)
      throw failed("@index function can only be evaluated inside a collection template iteration scope.");
    return scope.index + (finite(args.offset) ?? 0);
  },
  required: ({ value }) =>
    result(
      value !== null && value !== undefined && value !== "" && !(Array.isArray(value) && value.length === 0),
      "This field is required.",
    ),
  regex: (args) => {
    if (!dialect) throw new Pending(loadRegex());
    let pattern: RegExp;
    try {
      pattern = dialect.compileRegex(toText(args.pattern));
    } catch (error) {
      if (error instanceof dialect.RegexError) throw failed(`Invalid regex pattern (${error.reason})`);
      throw error;
    }
    const value = toText(args.value);
    if (Array.from(value).length > dialect.MAX_VALUE) return result(false, "Value is too long to match.");
    return result(pattern.test(value), "Value does not match required pattern.");
  },
  length: (args) => {
    const { value } = args;
    return range(typeof value === "string" || Array.isArray(value) ? value.length : 0, args, "length");
  },
  numeric: (args) => {
    const number = toNumber(args.value);
    return Number.isFinite(number)
      ? range(number, args, "value")
      : result(false, "Value must be a valid number.");
  },
  email: ({ value }) =>
    result(
      typeof value === "string" && EMAIL.test(value),
      "Please enter a valid email address (e.g. user@example.com).",
      {
        code: "INVALID_EMAIL",
        severity: "error",
      },
    ),
  formatString: (args, scope) =>
    parser
      .parse(toText(args.value))
      .map((part) => toText(typeof part === "string" ? part : scope.resolve(wire(part))))
      .join(""),
  formatNumber: (args) => {
    const number = finite(args.value);
    return number === undefined ? "" : numberFormat(digits(args)).format(number);
  },
  formatCurrency: (args) => {
    const number = finite(args.value);
    if (number === undefined) return "";
    const currency = toText(args.currency).toUpperCase();
    const options = digits(args, 2);
    try {
      return numberFormat({ ...options, style: "currency", currency }).format(number);
    } catch {
      // A malformed code keeps the locale's currency layout, with the code where the symbol goes.
      return numberFormat({ ...options, style: "currency", currency: "USD", currencyDisplay: "code" })
        .formatToParts(number)
        .map((part) => (part.type === "currency" ? currency : part.value))
        .join("");
    }
  },
  formatDate,
  pluralize: (args) => {
    const number = toNumber(args.value);
    const exact = ["zero", "one", "two"][number];
    const category =
      exact !== undefined && args[exact] !== undefined
        ? exact
        : Number.isFinite(number)
          ? plurals.select(number)
          : "other";
    return toText(args[category] ?? args.other);
  },
  openUrl: ({ url }, scope) => {
    if (!scope.userActivated) throw failed("openUrl requires user activation");
    scope.openUrl?.(toText(url));
  },
  and: logic("and", true),
  or: logic("or", false),
  not: ({ value }) => !toBoolean(value),
};
