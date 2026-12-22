// A bound on what an Express block compiles to, read from `@a2ui/agent`'s own parse of it before the stream
// compiles it. The compiler gives a component variable an id where it's named, but inlines a value variable (a
// list, a map, a literal, a call) at every reference, so a short block whose values name each other compiles to an
// envelope many orders larger than its text.
import type { ExpressCompiler } from "@a2ui/agent";
import { cleanExpressPayload, closeOpenString, splitCompleteStatements } from "./split.js";

type Value = ReturnType<ExpressCompiler["parseStatements"]>[number][2];

const isNode = (value: unknown): value is { kind: string } & Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) && "kind" in value;

type Statement = ReturnType<ExpressCompiler["parseStatements"]>[number];

/**
 * About how many characters `text`'s statements compile to, each value variable counted where it's named, or
 * `Infinity` when its complete statements don't parse.
 */
export function compiledSize(compiler: ExpressCompiler, components: ReadonlySet<string>, text: string) {
  // The library's readers disagree on both: its sentinel scan and statement split end a `#` comment only at `\n`,
  // its lexer and close-tag scan at `\r` too, so an inner tag can hide statements from one reading. Express needs
  // neither inside a block.
  if (/<a2ui|\r/i.test(text)) return Number.POSITIVE_INFINITY;
  // What the stream compiles: the block without its fence, cut after its complete statements, then the fragment
  // after them with an open string closed (`Text("Hel` as `Text("Hel")`), which it heals in a text slot. The parser
  // drops a line from its first error on, so the whole text alone would miss complete statements on an unfinished
  // line.
  const cleaned = cleanExpressPayload(text) ?? "";
  const [complete, fragment] = splitCompleteStatements(cleaned);
  let size = 0;
  if (complete.trim())
    try {
      size = statementsSize(components, compiler.parseStatements(complete, true, false));
    } catch {
      // The stream rejects a block whose complete statements don't parse once it ends, so rejecting it now costs a
      // valid block nothing, and no reading of the text that differs from the parser's can hide a statement.
      return Number.POSITIVE_INFINITY;
    }
  const healed = closeOpenString(fragment);
  for (const part of [cleaned, ...(healed === undefined ? [] : [`${complete}\n${healed}`])])
    size = Math.max(size, statementsSize(components, compiler.parseStatements(part, false, false)));
  return size;
}

function statementsSize(components: ReadonlySet<string>, statements: Statement[]) {
  // Each `surface(...)` starts a scope with its own variables, as the compiler's `buildUnits` groups them.
  const scopes: Statement[][] = [[]];
  for (const statement of statements) {
    const [kind, value] = statement;
    if (kind === "EXPR" && isNode(value) && value.kind === "call" && value.name === "surface")
      scopes.push([]);
    (scopes.at(-1) as Statement[]).push(statement);
  }
  return scopes.reduce((total, scope) => total + scopeSize(components, scope), 0);
}

function scopeSize(components: ReadonlySet<string>, statements: Statement[]) {
  const values = new Map<string, Value>();
  for (const [kind, name, value] of statements)
    if (kind === "ASSIGN" && !name.startsWith("$")) {
      if (isNode(value) && value.kind === "call" && components.has(value.name as string)) values.delete(name);
      else values.set(name, value);
    }
  const sizes = new Map<string, number>();
  const resolving = new Set<string>();
  const sizeOf = (value: unknown): number => {
    if (Array.isArray(value)) return value.reduce((total: number, each) => total + sizeOf(each) + 1, 2);
    if (!isNode(value)) return JSON.stringify(value ?? null).length;
    if (value.kind === "variable") {
      const name = value.name as string;
      const assigned = values.get(name);
      if (assigned === undefined || resolving.has(name)) return name.length;
      let size = sizes.get(name);
      if (size === undefined) {
        resolving.add(name);
        size = sizeOf(assigned);
        resolving.delete(name);
        sizes.set(name, size);
      }
      return size;
    }
    let size = 2 + String(value.name ?? value.path ?? "").length;
    for (const key of ["args", "entries", "kwargs"])
      if (key in value) {
        const children = value[key] as unknown[] | Record<string, unknown>;
        for (const [entry, child] of Object.entries(children))
          size += sizeOf(child) + (Array.isArray(children) ? 1 : entry.length + 2);
      }
    return size;
  };
  return statements.reduce((total, [, ...rest]) => total + sizeOf(rest.at(-1)) + 1, 0);
}
