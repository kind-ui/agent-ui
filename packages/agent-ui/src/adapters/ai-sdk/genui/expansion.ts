// A bound on what an Express block compiles to, read from `@a2ui/agent`'s own parse of it before the stream
// compiles it. The compiler gives a component variable an id where it's named, but inlines a value variable (a
// list, a map, a literal, a call) at every reference, so a short block whose values name each other compiles to an
// envelope many orders larger than its text.
import { type ExpressCompiler, ExpressSyntaxError } from "@a2ui/agent";

type Value = ReturnType<ExpressCompiler["parseStatements"]>[number][2];

const isNode = (value: unknown): value is { kind: string } & Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) && "kind" in value;

type Statement = ReturnType<ExpressCompiler["parseStatements"]>[number];

/**
 * About how many characters `text`'s statements compile to, each value variable counted where it's named, or
 * `Infinity` when the parser can't read it for a reason other than a statement still being written.
 */
export function compiledSize(compiler: ExpressCompiler, components: ReadonlySet<string>, text: string) {
  // The parser drops a line from its first error on, and a block's last line is usually unfinished, so the text
  // up to the last separator is read as well: the stream compiles the statements before it.
  const cut = Math.max(text.lastIndexOf("\n"), text.lastIndexOf(";")) + 1;
  const parts = new Set([text, text.slice(0, cut)]);
  // The stream also compiles an unfinished last statement with its string closed (`Text("Hel` as `Text("Hel")`),
  // so the tail is read that way too: its string closed, then its brackets.
  const tail = text.slice(cut);
  if ((tail.match(/(?<!\\)"/g)?.length ?? 0) % 2 === 1) {
    let closers = "";
    for (const char of tail.replace(/"(?:\\.|[^"\\])*"/g, "")) {
      if (char === "(") closers = `)${closers}`;
      else if (char === "[") closers = `]${closers}`;
      else if (char === "{") closers = `}${closers}`;
      else if (")]}".includes(char)) closers = closers.slice(1);
    }
    parts.add(`${text}"${closers}`);
  }
  let size = 0;
  for (const part of parts) {
    const statements = compiler.parseStatements(part, false, false);
    if (statements.length === 0 && part.trim())
      try {
        compiler.parseStatements(part, true, false);
      } catch (error) {
        // A syntax error comes as is from the lexer and wrapped from the parser; anything else (a stack overflow on
        // deep nesting) means the parser can't read the block at all.
        const syntax =
          error instanceof ExpressSyntaxError || (error as Error).cause instanceof ExpressSyntaxError;
        if (!syntax) return Number.POSITIVE_INFINITY;
      }
    size = Math.max(size, statementsSize(components, statements));
  }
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
