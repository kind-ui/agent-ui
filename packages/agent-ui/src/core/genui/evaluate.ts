import type { DataModel } from "@a2ui/web_core/state";
import type { CatalogSpec, FunctionSpec, PropKind } from "./catalog.js";
import { GenuiError } from "./errors.js";
import { type FunctionScope, type GenuiFunction, toBoolean, toNumber, toText } from "./functions.js";

// Resolves dynamic values (A2UI v1.0 "Data model representation: binding, scope"): `@path` bindings against a
// scope, `@call` function calls in the catalog they resolve to, and plain values with their `@@` keys unescaped.

export type Json = Record<string, unknown>;

export const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Sets a data property, so a key named `__proto__` stays a key. */
/** A record's own entry, so a key such as `constructor` or `__proto__` never reads the prototype. */
export const own = <T>(record: Record<string, T> | undefined, key: string): T | undefined =>
  record && Object.hasOwn(record, key) ? record[key] : undefined;

export function put(target: Json, key: string, value: unknown) {
  Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
}

const IDENTIFIER = /^[\p{XID_Start}_]\p{XID_Continue}*$/u;

/** A `ValidationError`, at a JSON Pointer into the message. */
export function invalid(message: string, path?: string, code?: string) {
  const error = new GenuiError("ValidationError", message, code);
  if (path !== undefined) error.path = path;
  return error;
}

/** Fails on any key of `value` that `allowed` doesn't list. */
export function keysOnly(value: Json, allowed: readonly string[], path: string) {
  for (const key of Object.keys(value))
    if (!allowed.includes(key)) throw invalid(`Unknown property '${key}'`, `${path}/${key}`);
}

/** Fails unless `value` is a UAX #31 identifier, as ids, types, names and extension keys must be. */
export function identifier(value: unknown, what: string, path: string) {
  if (typeof value !== "string" || !IDENTIFIER.test(value))
    throw invalid(`${what} '${String(value)}' must be a valid UAX #31 identifier`, path);
}

/** Checks a `metadata` envelope: `{ extensions }`, its keys identifiers. */
export function checkMetadata(value: unknown, path: string) {
  if (!isObject(value)) throw invalid("Metadata must be an object", path);
  keysOnly(value, ["extensions"], path);
  if (value.extensions === undefined) return;
  if (!isObject(value.extensions))
    throw invalid("Metadata extensions must be an object", `${path}/extensions`);
  for (const key of Object.keys(value.extensions))
    identifier(key, "Extension key", `${path}/extensions/${key}`);
}

const jsonType = (value: unknown) =>
  Array.isArray(value)
    ? "array"
    : value === null
      ? "null"
      : typeof value === "object"
        ? "object"
        : typeof value;

/** An argument the call leaves out but the function requires, or whose literal isn't the type it declares. */
export function badArgument(spec: FunctionSpec, args: Json): [arg: string, problem: string] | undefined {
  for (const arg of spec.required ?? [])
    if (!Object.hasOwn(args, arg)) return [arg, `needs argument '${arg}'`];
  for (const [arg, type] of Object.entries(spec.types ?? {})) {
    const value = args[arg];
    if (!Object.hasOwn(args, arg) || (isObject(value) && ("@path" in value || "@call" in value))) continue;
    if (type === "integer" ? !Number.isInteger(value) : jsonType(value) !== type)
      return [arg, `argument '${arg}' must be ${type}`];
  }
  return undefined;
}

/** Resolves a data path against a scope, as a template item's relative paths are. */
export function resolvePath(path: string, scope = "/"): string {
  if (path.startsWith("/")) return path;
  const base = scope.length > 1 && scope.endsWith("/") ? scope.slice(0, -1) : scope;
  if (path === "" || path === ".") return base || "/";
  return `${base === "/" ? "" : base}/${path}`;
}

/** What evaluation needs from the surface it runs on. */
export interface Host {
  readonly id: string;
  readonly data: DataModel;
  /** The catalog a call resolves to: the one it names, else the default. Throws a `CatalogError`. */
  catalog(id: string | undefined, fallback: string | undefined, what: string): CatalogSpec;
  readonly functions: Record<string, GenuiFunction>;
  /** Opens a URL after the URL policy, for `openUrl`. */
  openUrl(url: string): void;
}

export type Scope = {
  host: Host;
  /** The data path relative bindings resolve against. */
  path: string;
  /** Template indexes, innermost last. */
  indexes: readonly number[];
  /** The catalog calls without a `catalogId` run in. */
  catalogId: string | undefined;
  /** Collects the absolute paths read, for a node to follow. */
  reads?: Set<string>;
  userActivated?: boolean;
  /** Nesting of calls and interpolations so far. */
  depth?: number;
  /** Inside a `formatString` interpolation, where a misplaced `@index` is a runtime error. */
  interpolated?: boolean;
};

const MAX_EXPRESSION_DEPTH = 100;

/** Reads the data model, recording the path; objects are copied so a snapshot never changes under its reader. */
export function read(path: string, scope: Scope, copy = true): unknown {
  scope.reads?.add(path);
  const value = scope.host.data.get(path);
  return copy && typeof value === "object" && value !== null ? structuredClone(value) : value;
}

/** Resolves a dynamic value. Throws a `GenuiError` for a failed call or a bad path. */
export function evaluate(value: unknown, scope: Scope): unknown {
  if (Array.isArray(value)) return value.map((each) => evaluate(each, scope));
  if (!isObject(value)) return value;
  if (typeof value["@path"] === "string") return read(resolvePath(value["@path"], scope.path), scope);
  if (typeof value["@call"] === "string") return call(value, scope);
  const out: Json = {};
  for (const [key, each] of Object.entries(value))
    put(out, key.startsWith("@@") ? key.slice(1) : key, evaluate(each, scope));
  return out;
}

function call(value: Json, scope: Scope): unknown {
  const name = value["@call"] as string;
  const depth = (scope.depth ?? 0) + 1;
  if (depth > MAX_EXPRESSION_DEPTH)
    throw new GenuiError("RecursionError", "Global recursion limit exceeded", "RECURSION_LIMIT_EXCEEDED");
  const { host } = scope;
  // System functions belong to no catalog.
  const catalog = name.startsWith("@")
    ? undefined
    : host.catalog(value.catalogId as string | undefined, scope.catalogId, `Function call '${name}'`);
  const spec = own(catalog?.functions, name);
  const run = own(host.functions, name);
  if (spec?.callers === "agentOnly")
    throw new GenuiError(
      "ExpressionError",
      `Function '${name}' is agentOnly and cannot be called by renderer`,
    );
  if ((catalog && !spec) || !run) throw new GenuiError("ExpressionError", `Unrecognized function '${name}'`);
  const rawArgs = isObject(value.args) ? value.args : {};
  const bad = spec && badArgument(spec, rawArgs);
  if (bad) throw new GenuiError("ExpressionError", `Function '${name}' ${bad[1]}`);
  if (spec?.activation && !scope.userActivated)
    throw new GenuiError("ExpressionError", `Function '${name}' requires user activation`);
  const inner: Scope = { ...scope, depth };
  const args: Json = {};
  for (const [key, each] of Object.entries(rawArgs)) put(args, key, evaluate(each, inner));
  const functionScope: FunctionScope = {
    // `${…}` parts inside `formatString` run in the catalog it resolved to.
    resolve: (part) =>
      evaluate(part, { ...inner, catalogId: catalog?.id ?? scope.catalogId, interpolated: true }),
    index: scope.indexes.at(-1),
    userActivated: scope.userActivated === true,
    openUrl: (url) => host.openUrl(url),
  };
  // A static `@index` outside a template is a malformed component; one in an interpolation fails as it runs.
  if (name === "@index" && scope.indexes.length === 0 && !scope.interpolated)
    throw new GenuiError(
      "ValidationError",
      "@index function can only be evaluated inside a collection template iteration scope.",
    );
  return run(args, functionScope);
}

/** A resolved value as a property of `kind` reads it ("`DynamicBoolean` and `CheckRule` Coercion"). */
export function coerce(value: unknown, kind: PropKind): unknown {
  if (kind === "boolean") return toBoolean(value);
  if (value === undefined) return value;
  if (kind === "string") return toText(value);
  if (kind === "number") return value === null ? value : toNumber(value);
  if (kind === "list")
    return Array.isArray(value) ? value.map(toText) : value === null ? [] : [toText(value)];
  return value;
}
