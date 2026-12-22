// A bound on what an Express block compiles to, read from `@a2ui/agent`'s own parse of it before the stream
// compiles it. The compiler gives a component variable an id where it's named, but inlines a value variable (a
// list, a map, a literal, a call) at every reference, so a short block whose values name each other compiles to an
// envelope many orders larger than its text.
import type { ExpressCompiler } from "@a2ui/agent";

type Value = ReturnType<ExpressCompiler["parseStatements"]>[number][2];

const isNode = (value: unknown): value is { kind: string } & Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) && "kind" in value;

/** About how many characters `text`'s statements compile to, each value variable counted where it's named. */
export function compiledSize(compiler: ExpressCompiler, components: ReadonlySet<string>, text: string) {
  const statements = compiler.parseStatements(text, false, false);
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
