// A bound on how far an Express block grows as it compiles, read before the compiler sees it. The compiler gives a
// component variable an id where it's named, but inlines a value variable (a list, a map, a literal, a call) at
// every reference, so a short block whose values name each other many times compiles to an envelope many orders
// larger than its text. This counts what each statement compiles to the same way, in characters of the block.

type Statement = { name: string | undefined; length: number; code: string };

const NAME = /[A-Za-z_]\w*/y;

/** The block's statements: each top-level line, with strings and comments left out of its `code`. */
function statements(block: string): Statement[] {
  const found: Statement[] = [];
  let code = "";
  let start = 0;
  let depth = 0;
  const end = (at: number) => {
    const assignment = /^\s*([A-Za-z_]\w*)\s*=(?!=)/.exec(code);
    if (code.trim())
      found.push({
        name: assignment?.[1],
        length: at - start,
        code: assignment ? code.slice(assignment[0].length) : code,
      });
    code = "";
    start = at;
  };
  for (let at = 0; at < block.length; ) {
    const char = block[at] as string;
    if (char === "#" || (char === "/" && block[at + 1] === "/")) {
      const line = block.indexOf("\n", at);
      at = line < 0 ? block.length : line;
    } else if (
      char === '"' ||
      ((char === "r" || char === "R") && block[at + 1] === '"' && !/\w/.test(block[at - 1] ?? ""))
    ) {
      const quote = char === '"' ? at : at + 1;
      const raw = quote !== at;
      const triple = block.startsWith('"""', quote);
      const close = triple ? '"""' : '"';
      let next = quote + close.length;
      while (next < block.length && !block.startsWith(close, next))
        next += !raw && block[next] === "\\" ? 2 : 1;
      at = Math.min(block.length, next + close.length);
      code += '""';
    } else if (char === "\n" && depth <= 0) {
      end(at);
      at += 1;
    } else {
      if ("([{".includes(char)) depth += 1;
      else if (")]}".includes(char)) depth -= 1;
      code += char;
      at += 1;
    }
  }
  end(block.length);
  return found;
}

/**
 * How many characters the block's statements add up to once each value variable they name is counted again
 * where it's named: an upper bound, give or take a constant factor, on what the block compiles to.
 */
export function expandedSize(block: string, components: ReadonlySet<string>) {
  const parts = statements(block);
  const values = new Map<string, Statement>();
  for (const statement of parts) {
    const call = /^\s*([A-Za-z_]\w*)\s*\(/.exec(statement.code);
    if (statement.name && !(call && components.has(call[1] as string))) values.set(statement.name, statement);
  }
  const sizes = new Map<string, number>();
  const sizeOf = (statement: Statement, resolving: Set<string>): number => {
    let size = statement.length;
    for (let at = 0; at < statement.code.length; at += 1) {
      NAME.lastIndex = at;
      const match = NAME.exec(statement.code);
      if (!match || /[\w$/]/.test(statement.code[at - 1] ?? "")) continue;
      at += match[0].length - 1;
      const value = values.get(match[0]);
      if (!value || resolving.has(match[0])) continue;
      let known = sizes.get(match[0]);
      if (known === undefined) {
        resolving.add(match[0]);
        known = sizeOf(value, resolving);
        resolving.delete(match[0]);
        sizes.set(match[0], known);
      }
      size += known;
    }
    return size;
  };
  return parts.reduce((total, statement) => total + sizeOf(statement, new Set()), 0);
}
