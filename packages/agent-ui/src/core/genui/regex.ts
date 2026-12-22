// The A2UI regex dialect (A2UI v1.0 "The `regex` function"): a portable subset of ECMAScript patterns in Unicode
// mode, and the static safety check that runs before any matching. A pattern outside the dialect, or one the check
// rejects, throws a `RegexError` with the spec's reason: UNSUPPORTED_SYNTAX, PATTERN_TOO_LONG, NESTED_QUANTIFIER,
// OVERLAPPING_ALTERNATION or ADJACENT_OVERLAP.

/** Code point ranges, flat and sorted: `[start, end, start, end, …]`, inclusive. */
type Ranges = readonly number[];

type Repeat = { kind: "repeat"; child: Node; min: number; max: number };
type Node =
  | { kind: "empty" }
  | { kind: "anchor"; start?: true }
  | { kind: "set"; ranges: Ranges }
  | { kind: "look"; child: Node }
  | { kind: "group"; child: Node }
  | { kind: "seq"; items: Node[] }
  | { kind: "alt"; branches: Node[] }
  | Repeat;

/** Patterns longer than this many code points are rejected. */
export const MAX_PATTERN = 256;
/** Values longer than this many code points never match. */
export const MAX_VALUE = 4096;
const CHOICES = MAX_VALUE;
const WORK = 4 * MAX_VALUE * MAX_VALUE;

export class RegexError extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

const unsupported = () => new RegexError("UNSUPPORTED_SYNTAX");

function normalize(ranges: readonly number[]): Ranges {
  const pairs: [number, number][] = [];
  for (let i = 0; i < ranges.length; i += 2) pairs.push([ranges[i] as number, ranges[i + 1] as number]);
  pairs.sort((a, b) => a[0] - b[0]);
  const out: number[] = [];
  for (const [start, end] of pairs) {
    const last = out.length - 1;
    if (last > 0 && start <= (out[last] as number) + 1) out[last] = Math.max(out[last] as number, end);
    else out.push(start, end);
  }
  return out;
}

const union = (...sets: Ranges[]) => normalize(sets.flat());

function complement(ranges: Ranges): Ranges {
  const out: number[] = [];
  let next = 0;
  for (let i = 0; i < ranges.length; i += 2) {
    if ((ranges[i] as number) > next) out.push(next, (ranges[i] as number) - 1);
    next = (ranges[i + 1] as number) + 1;
  }
  if (next <= 0x10ffff) out.push(next, 0x10ffff);
  return out;
}

function overlap(a: Ranges, b: Ranges): boolean {
  for (let i = 0; i < a.length; i += 2)
    for (let j = 0; j < b.length; j += 2)
      if ((a[i] as number) <= (b[j + 1] as number) && (b[j] as number) <= (a[i + 1] as number)) return true;
  return false;
}

// `\d`, `\w` and `\b` are ASCII-only; `\s` is ECMAScript's WhiteSpace and LineTerminator set.
const DIGIT: Ranges = [0x30, 0x39];
const WORD: Ranges = [0x30, 0x39, 0x41, 0x5a, 0x5f, 0x5f, 0x61, 0x7a];
const SPACE = normalize([
  9, 0xd, 0x20, 0x20, 0xa0, 0xa0, 0x1680, 0x1680, 0x2000, 0x200a, 0x2028, 0x2029, 0x202f, 0x202f, 0x205f,
  0x205f, 0x3000, 0x3000, 0xfeff, 0xfeff,
]);
const DOT = complement([0xa, 0xa, 0xd, 0xd, 0x2028, 0x2029]);
const CLASS_ESCAPES: Record<string, Ranges> = {
  d: DIGIT,
  D: complement(DIGIT),
  w: WORD,
  W: complement(WORD),
  s: SPACE,
  S: complement(SPACE),
};
const CONTROL: Record<string, number> = { t: 9, n: 0xa, v: 0xb, f: 0xc, r: 0xd };
const SYNTAX = "^$\\.*+?()[]{}|/";

/** Parses a pattern in the dialect, throwing UNSUPPORTED_SYNTAX for anything outside it. */
function parse(pattern: string): Node {
  const chars = Array.from(pattern);
  let at = 0;
  const peek = () => chars[at];
  const eat = (char: string) => {
    if (chars[at] !== char) return false;
    at++;
    return true;
  };
  const isDigit = (char: string | undefined) => char !== undefined && char >= "0" && char <= "9";

  const hex = (text: string) => {
    if (!/^[0-9A-Fa-f]+$/.test(text)) throw unsupported();
    return Number.parseInt(text, 16);
  };
  const fixedHex = (count: number) => {
    const text = chars.slice(at, at + count).join("");
    at += count;
    return text.length === count ? hex(text) : hex("");
  };

  // The escape after a `\`: a code point, or a set for a class escape.
  const escaped = (inClass: boolean): number | Ranges => {
    const char = chars[at++];
    if (char === undefined) throw unsupported();
    if (char in CLASS_ESCAPES) return CLASS_ESCAPES[char] as Ranges;
    if (char in CONTROL) return CONTROL[char] as number;
    if (char === "0" && !isDigit(peek())) return 0;
    if (char === "x") return fixedHex(2);
    if (char === "u") {
      if (!eat("{")) return fixedHex(4);
      const end = chars.indexOf("}", at);
      if (end === -1) throw unsupported();
      const code = hex(chars.slice(at, end).join(""));
      at = end + 1;
      if (code > 0x10ffff) throw unsupported();
      return code;
    }
    if (inClass && char === "b") return 8;
    if (SYNTAX.includes(char) || (inClass && char === "-")) return char.codePointAt(0) as number;
    throw unsupported();
  };

  const charClass = (): Node => {
    const negated = eat("^");
    const ranges: number[] = [];
    const member = (): number | Ranges => {
      const char = chars[at++];
      if (char === undefined) throw unsupported();
      return char === "\\" ? escaped(true) : (char.codePointAt(0) as number);
    };
    while (!eat("]")) {
      const low = member();
      if (peek() === "-" && chars[at + 1] !== undefined && chars[at + 1] !== "]") {
        at++;
        const high = member();
        if (typeof low !== "number" || typeof high !== "number" || low > high) throw unsupported();
        ranges.push(low, high);
      } else if (typeof low === "number") ranges.push(low, low);
      else ranges.push(...low);
    }
    const set = normalize(ranges);
    return { kind: "set", ranges: negated ? complement(set) : set };
  };

  const integer = () => {
    const start = at;
    while (isDigit(peek())) at++;
    return start === at ? undefined : Number(chars.slice(start, at).join(""));
  };

  const quantified = (child: Node): Node => {
    const char = peek();
    let min: number;
    let max: number;
    if (char === "*" || char === "+" || char === "?") {
      at++;
      min = char === "+" ? 1 : 0;
      max = char === "?" ? 1 : Number.POSITIVE_INFINITY;
    } else if (eat("{")) {
      const low = integer();
      if (low === undefined) throw unsupported();
      min = low;
      max = eat(",") ? (integer() ?? Number.POSITIVE_INFINITY) : low;
      if (!eat("}") || min > max || min > 65535 || (max !== Number.POSITIVE_INFINITY && max > 65535))
        throw unsupported();
    } else return child;
    eat("?");
    if (child.kind === "anchor" || child.kind === "look") throw unsupported();
    return { kind: "repeat", child, min, max };
  };

  const atom = (): Node => {
    const char = chars[at++] as string;
    if (char === ".") return { kind: "set", ranges: DOT };
    if (char === "[") return charClass();
    if (char === "^") return { kind: "anchor", start: true };
    if (char === "$") return { kind: "anchor" };
    if (char === "(") {
      if (!eat("?") || eat(":")) return { kind: "group", child: disjunction(true) };
      if (eat("=") || eat("!")) return { kind: "look", child: disjunction(true) };
      throw unsupported();
    }
    if (char === "\\") {
      if (eat("b") || eat("B")) return { kind: "anchor" };
      const value = escaped(false);
      return { kind: "set", ranges: typeof value === "number" ? [value, value] : value };
    }
    if ("*+?{}]".includes(char)) throw unsupported();
    const code = char.codePointAt(0) as number;
    return { kind: "set", ranges: [code, code] };
  };

  const disjunction = (inGroup: boolean): Node => {
    const branches: Node[] = [];
    let items: Node[] = [];
    for (;;) {
      const char = peek();
      if (char !== undefined && char !== ")" && char !== "|") {
        items.push(quantified(atom()));
        continue;
      }
      branches.push(
        items.length === 0
          ? { kind: "empty" }
          : items.length === 1
            ? (items[0] as Node)
            : { kind: "seq", items },
      );
      items = [];
      at++;
      if (char === "|") continue;
      if ((char === ")") !== inGroup) throw unsupported();
      return branches.length === 1 ? (branches[0] as Node) : { kind: "alt", branches };
    }
  };

  return disjunction(false);
}

const childrenOf = (node: Node): Node[] =>
  node.kind === "seq"
    ? node.items
    : node.kind === "alt"
      ? node.branches
      : "child" in node
        ? [node.child]
        : [];

const some = (node: Node, test: (node: Node) => boolean): boolean =>
  test(node) || childrenOf(node).some((child) => some(child, test));

const unwrap = (node: Node): Node => (node.kind === "group" ? unwrap(node.child) : node);

function nullable(node: Node): boolean {
  switch (node.kind) {
    case "set":
      return false;
    case "repeat":
      return node.min === 0 || nullable(node.child);
    case "seq":
      return node.items.every(nullable);
    case "alt":
      return node.branches.some(nullable);
    case "group":
      return nullable(node.child);
    default:
      return true;
  }
}

/** The code points that can start (or, `fromEnd`, end) a non-empty match of `node`. */
function edge(node: Node, fromEnd = false): Ranges {
  switch (node.kind) {
    case "set":
      return node.ranges;
    case "group":
    case "repeat":
      return edge(node.child, fromEnd);
    case "alt":
      return union(...node.branches.map((branch) => edge(branch, fromEnd)));
    case "seq": {
      const acc: Ranges[] = [];
      for (const item of fromEnd ? [...node.items].reverse() : node.items) {
        acc.push(edge(item, fromEnd));
        if (!nullable(item)) break;
      }
      return union(...acc);
    }
    default:
      return [];
  }
}

/** Every code point `node` consumes, outside lookaheads. */
const consumed = (node: Node): Ranges =>
  node.kind === "set" ? node.ranges : node.kind === "look" ? [] : union(...childrenOf(node).map(consumed));

const isRepeat = (node: Node): node is Repeat => node.kind === "repeat";
const unbounded = (node: Node) => some(node, (each) => isRepeat(each) && each.max === Infinity);
// A repeat that isn't `{1}` or `{0}`.
const effective = (node: Node): node is Repeat =>
  isRepeat(node) && node.max !== 0 && !(node.min === 1 && node.max === 1);

function branchesOverlap(branches: Node[]): boolean {
  const firsts = branches.map((branch) => edge(unwrap(branch)));
  return firsts.some((a, i) => firsts.slice(i + 1).some((b) => overlap(a, b)));
}

const overlappingAlt = (node: Node) =>
  some(node, (each) => each.kind === "alt" && branchesOverlap(each.branches));

const cap = (value: number, limit: number) => (value > limit ? limit + 1 : value);
const times = (a: number, b: number, limit: number) => (a === 0 || b === 0 ? 0 : cap(a * b, limit));
const power = (base: number, exponent: number, limit: number) =>
  base <= 1 || exponent <= 0 ? 1 : cap(base ** Math.min(exponent, 64), limit);

const nestedLookahead = (node: Node, inside = false): boolean =>
  (node.kind === "look" && inside) ||
  childrenOf(node).some((child) => nestedLookahead(child, inside || node.kind === "look"));

// Rule 2: a quantifier with an upper bound over 1 that repeats an unbounded quantifier, a nullable body that can
// consume characters, or a zero-width body without bound or more than 16 times.
function nestedQuantifier(node: Node): boolean {
  if (isRepeat(node) && node.max > 1) {
    const body = unwrap(node.child);
    const starts = edge(body);
    if (unbounded(body) || (nullable(body) && starts.length > 0) || (starts.length === 0 && node.max > 16))
      return true;
  }
  return childrenOf(node).some(nestedQuantifier);
}

// Rule 3: an alternation whose branches can start with the same character, inside an unbounded quantifier or under
// bounded quantifiers whose cumulative branch factor exceeds the choice budget.
function overlappingAlternation(node: Node, repeats = 1): boolean {
  if (isRepeat(node))
    return node.max > 0 && overlappingAlternation(node.child, times(repeats, node.max, CHOICES));
  if (
    node.kind === "alt" &&
    branchesOverlap(node.branches) &&
    (repeats === Infinity || (repeats > 1 && power(node.branches.length, repeats, CHOICES) > CHOICES))
  )
    return true;
  return childrenOf(node).some((child) => overlappingAlternation(child, repeats));
}

function leadingLookahead(node: Node): boolean {
  switch (node.kind) {
    case "look":
      return true;
    case "group":
    case "repeat":
      return leadingLookahead(node.child);
    case "alt":
      return node.branches.some(leadingLookahead);
    case "seq":
      for (const item of node.items) {
        if (leadingLookahead(item)) return true;
        if (!nullable(item)) break;
      }
      return false;
    default:
      return false;
  }
}

type Estimate = {
  /** Worst-case steps for one evaluation from one position. */
  work: number;
  /** End positions it can hand to what follows: the retries it causes there. */
  backtrack: number;
  /** Bounded choices the backtracking can make. */
  choices: number;
  /** A repeated body whose choices amplify past the budget, such as `(a{1,2})+`. */
  ambiguous: boolean;
  /** The reason one repeat overflows its own budget, such as `^(?:a|ab){11,12}a$`. */
  overflow?: string | undefined;
  /** Exact steps of a deterministic run of literals, else `undefined`. */
  unit?: number | undefined;
};

const STEP: Estimate = { work: 1, backtrack: 1, choices: 1, ambiguous: false, unit: 1 };

// Rule 4's backtracking estimate over a value of MAX_VALUE code points. `follow` is what can come right after
// `node`, and `look` whether a lookahead can run before the next character.
function estimate(node: Node, follow: Ranges, look: boolean): Estimate {
  switch (node.kind) {
    case "group":
      return estimate(node.child, follow, look);
    case "look": {
      const { work, choices, ambiguous, overflow } = estimate(node.child, [], false);
      return { work, backtrack: 1, choices: choices > CHOICES ? CHOICES + 1 : 1, ambiguous, overflow };
    }
    case "alt": {
      const parts = node.branches.map((branch) => estimate(branch, follow, look));
      const ambiguous = parts.some((part) => part.ambiguous);
      const overflow = parts.find((part) => part.overflow)?.overflow;
      const empties = node.branches.filter(nullable).length;
      if (
        branchesOverlap(node.branches) ||
        empties > 1 ||
        (empties > 0 && (overlap(edge(node), follow) || look))
      ) {
        const sum = (key: "work" | "backtrack" | "choices", limit: number) =>
          parts.reduce((total, part) => cap(total + part[key], limit), 0);
        return {
          work: sum("work", WORK),
          backtrack: sum("backtrack", WORK),
          choices: sum("choices", CHOICES),
          ambiguous,
          overflow,
        };
      }
      const most = (key: "work" | "backtrack" | "choices") => Math.max(1, ...parts.map((part) => part[key]));
      const units = parts.every((part) => part.unit !== undefined);
      return {
        work: most("work"),
        backtrack: most("backtrack"),
        choices: most("choices"),
        ambiguous,
        overflow,
        unit: units ? parts.reduce((total, part) => total + (part.unit as number), 0) : undefined,
      };
    }
    case "seq": {
      const follows: Ranges[] = [];
      const looks: boolean[] = [];
      let rest: Ranges = [];
      let restNullable = true;
      let restLook = false;
      for (let i = node.items.length - 1; i >= 0; i--) {
        const item = node.items[i] as Node;
        follows[i] = restNullable ? union(rest, follow) : rest;
        looks[i] = restLook || (restNullable && look);
        if (nullable(item)) {
          rest = union(edge(item), rest);
          restLook ||= leadingLookahead(item);
        } else {
          rest = edge(item);
          restNullable = false;
          restLook = leadingLookahead(item);
        }
      }
      let work = 0;
      let backtrack = 1;
      let choices = 1;
      let ambiguous = false;
      let overflow: string | undefined;
      let run = 0;
      let units = 0;
      let allUnits = true;
      // A run of literals costs one step per 16 code points, for each retry of what came before it.
      const flush = () => {
        if (run === 0) return;
        const chunks = Math.floor(run / 16);
        work = cap(work + (chunks > 0 ? times(backtrack, chunks, WORK) : 1), WORK);
        run = 0;
      };
      node.items.forEach((item, i) => {
        const part = estimate(item, follows[i] as Ranges, looks[i] as boolean);
        if (part.unit !== undefined) {
          run += part.unit;
          units += part.unit;
          return;
        }
        allUnits = false;
        flush();
        work = cap(work + times(backtrack, part.work, WORK), WORK);
        backtrack = times(backtrack, part.backtrack, WORK);
        choices = times(choices, part.choices, CHOICES);
        ambiguous ||= part.ambiguous;
        overflow ??= part.overflow;
      });
      flush();
      return {
        work: Math.max(1, work),
        backtrack,
        choices,
        ambiguous,
        overflow,
        unit: allUnits ? units : undefined,
      };
    }
    case "repeat": {
      if (node.max === 0) return { ...STEP, unit: 0 };
      const many = node.max > 1;
      const child = estimate(
        node.child,
        many ? union(edge(node.child), follow) : follow,
        (many && leadingLookahead(node.child)) || look,
      );
      const reachesSuffix = overlap(consumed(node.child), follow) || look;
      if (node.max === Infinity) {
        if (child.backtrack > 1 || child.choices > 1)
          return {
            work: WORK + 1,
            backtrack: WORK + 1,
            choices: CHOICES + 1,
            ambiguous: true,
            overflow: child.overflow,
          };
        return {
          work: times(MAX_VALUE, child.work, WORK),
          backtrack: reachesSuffix ? MAX_VALUE : 1,
          choices: reachesSuffix ? 16 : 1,
          ambiguous: child.ambiguous,
          overflow: child.overflow,
        };
      }
      const bodyBacktrack = power(child.backtrack, node.max, WORK);
      const bodyChoices = power(child.choices, node.max, CHOICES);
      const bodyWork = times(
        child.backtrack > 1 ? bodyBacktrack : Math.min(node.max, MAX_VALUE),
        child.work,
        WORK,
      );
      const span = reachesSuffix && node.min < node.max ? Math.min(node.max - node.min + 1, MAX_VALUE) : 1;
      const backtrack = times(bodyBacktrack, span, WORK);
      const choices = times(bodyChoices, span, CHOICES);
      const work = Math.max(bodyWork, backtrack);
      let overflow = child.overflow;
      if (
        !overflow &&
        many &&
        child.choices <= CHOICES &&
        child.work <= WORK &&
        (choices > CHOICES || work > WORK)
      )
        overflow = overlappingAlt(node.child) ? "OVERLAPPING_ALTERNATION" : "NESTED_QUANTIFIER";
      return {
        work,
        backtrack,
        choices,
        ambiguous: child.ambiguous || (many && (bodyChoices > CHOICES || bodyBacktrack > WORK)),
        overflow,
        unit: node.min === 1 && node.max === 1 ? child.unit : undefined,
      };
    }
    default:
      return STEP;
  }
}

// The code points of quantified subexpressions at the leading or trailing edge of `node` that `pick` selects,
// looking past nullable items.
function edgeRepeats(node: Node, fromEnd: boolean, pick: (repeat: Repeat) => Ranges | undefined): Ranges {
  switch (node.kind) {
    case "group":
      return edgeRepeats(node.child, fromEnd, pick);
    case "repeat":
      return node.max === 0 ? [] : (pick(node) ?? edgeRepeats(node.child, fromEnd, pick));
    case "alt":
      return union(...node.branches.map((branch) => edgeRepeats(branch, fromEnd, pick)));
    case "seq": {
      const acc: Ranges[] = [];
      for (const item of fromEnd ? [...node.items].reverse() : node.items) {
        acc.push(edgeRepeats(item, fromEnd, pick));
        if (!nullable(item)) break;
      }
      return union(...acc);
    }
    default:
      return [];
  }
}

const unboundedChars = (repeat: Repeat) => (repeat.max === Infinity ? consumed(repeat.child) : undefined);
const wideChars = (fromEnd: boolean) => (repeat: Repeat) =>
  repeat.max === Infinity ? [] : repeat.max - repeat.min > 64 ? edge(repeat.child, fromEnd) : undefined;

// Rule 4: an unbounded quantifier next to another, or to a bounded one spanning more than 64, whose facing
// characters overlap its own, with only zero-width or nullable items between them.
function adjacentOverlap(node: Node): boolean {
  if (node.kind === "seq") {
    const { items } = node;
    for (let i = 0; i < items.length; i++) {
      const trailing = edgeRepeats(items[i] as Node, true, unboundedChars);
      const trailingWide = edgeRepeats(items[i] as Node, true, wideChars(true));
      if (trailing.length === 0 && trailingWide.length === 0) continue;
      for (const item of items.slice(i + 1)) {
        const leading = edgeRepeats(item, false, unboundedChars);
        if (
          overlap(trailing, leading) ||
          overlap(trailing, edgeRepeats(item, false, wideChars(false))) ||
          overlap(trailingWide, leading)
        )
          return true;
        if (!nullable(item)) break;
      }
    }
  }
  return childrenOf(node).some(adjacentOverlap);
}

// Whether every match begins with `^`, so a search doesn't retry from every offset.
function startAnchored(node: Node): boolean {
  switch (node.kind) {
    case "anchor":
      return node.start === true;
    case "group":
      return startAnchored(node.child);
    case "repeat":
      return node.min > 0 && startAnchored(node.child);
    case "alt":
      return node.branches.every(startAnchored);
    case "seq": {
      const first = node.items.find((item) => item.kind !== "empty");
      return first !== undefined && startAnchored(first);
    }
    default:
      return false;
  }
}

// The reason a lone effective repeat exceeds the budget, so its rejection names the repeat's own fault.
function loneRepeatReason(node: Node): string | undefined {
  const found = (each: Node): Repeat[] => {
    if (effective(each)) return [each];
    if (each.kind !== "alt") return childrenOf(each).flatMap(found);
    return each.branches
      .map(found)
      .reduce((widest, next) => (next.length > widest.length ? next : widest), []);
  };
  const repeats = found(node);
  const repeat = repeats[0];
  if (repeats.length !== 1 || !repeat) return undefined;
  if (overlappingAlt(repeat.child)) return "OVERLAPPING_ALTERNATION";
  if (some(repeat.child, effective)) return "NESTED_QUANTIFIER";
  return undefined;
}

const compiled = new Map<string, RegExp>();

/** The compiled pattern once it passes the dialect and the safety check; throws a `RegexError` otherwise. */
export function compileRegex(pattern: string): RegExp {
  const known = compiled.get(pattern);
  if (known) return known;
  if (Array.from(pattern).length > MAX_PATTERN) throw new RegexError("PATTERN_TOO_LONG");
  const tree = parse(pattern);
  if (nestedLookahead(tree)) throw unsupported();
  if (nestedQuantifier(tree)) throw new RegexError("NESTED_QUANTIFIER");
  if (overlappingAlternation(tree)) throw new RegexError("OVERLAPPING_ALTERNATION");
  const root = estimate(tree, [], false);
  if (root.ambiguous) throw new RegexError("NESTED_QUANTIFIER");
  if (root.overflow) throw new RegexError(root.overflow);
  if (adjacentOverlap(tree)) throw new RegexError("ADJACENT_OVERLAP");
  const total = times(startAnchored(tree) ? 1 : MAX_VALUE, root.work, WORK);
  if (root.choices > CHOICES || total > WORK)
    throw new RegexError(loneRepeatReason(tree) ?? "ADJACENT_OVERLAP");
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, "u");
  } catch {
    throw unsupported();
  }
  if (compiled.size >= 256) compiled.delete(compiled.keys().next().value as string);
  compiled.set(pattern, regex);
  return regex;
}
