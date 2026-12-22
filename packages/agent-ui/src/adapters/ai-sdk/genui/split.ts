/*
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// What the Express stream compiles of a block, ported from `@a2ui/agent` 0.4.0
// (`src/inference-formats/express/response-stream.js`), which doesn't export it: `cleanExpressPayload`, which strips a
// Markdown fence around the block, and `splitCompleteStatements`, the cut between the statements it compiles and the
// one still being written. `tests/core/genui-server.test.mjs` checks this copy against the library's own.

const LEADING_FENCE = /^\s*(?:```[a-zA-Z0-9_-]*[ \t]*\r?\n|`+\s*)/;
const TRAILING_FENCE = /(?:\r?\n?[ \t]*```[a-zA-Z0-9_-]*|`+)\s*$/;

/** The block's text without a fence around it, or `undefined` while it may still be the start of one. */
export function cleanExpressPayload(text: string) {
  const stripped = text.trimStart();
  if (stripped.length > 0 && stripped.length <= 3 && "```".startsWith(stripped)) return undefined;
  if (stripped.startsWith("```") && !stripped.includes("\n")) return undefined;
  return text.replace(LEADING_FENCE, "").replace(TRAILING_FENCE, "");
}

const TRAILING_IDENT_CHAR = /\p{XID_Continue}$/u;

const hasPrecedingIdentChar = (source: string, i: number) =>
  i > 0 && TRAILING_IDENT_CHAR.test(source.slice(Math.max(0, i - 2), i));

const isRawStringStart = (source: string, i: number, n: number) =>
  (source[i] === "r" || source[i] === "R") &&
  i + 1 < n &&
  source[i + 1] === '"' &&
  !hasPrecedingIdentChar(source, i);

function scanDoubleQuoted(source: string, quoteStart: number, n: number, raw: boolean) {
  const delim = source.startsWith('"""', quoteStart) ? '"""' : '"';
  let i = quoteStart + delim.length;
  while (i < n) {
    if (!raw && source[i] === "\\") {
      if (i + 1 >= n) return undefined;
      i += 2;
      continue;
    }
    if (source.startsWith(delim, i)) return i + delim.length;
    i += 1;
  }
  return undefined;
}

/** Where a string or comment at `i` ends, and whether it was a closed string; `i` itself when there's none. */
function stepStringOrComment(source: string, i: number, n: number): [number, boolean] {
  const raw = isRawStringStart(source, i, n);
  if (raw || source[i] === '"') {
    const quote = raw ? i + 1 : i;
    const end = scanDoubleQuoted(source, quote, n, raw);
    if (end === undefined || (end === n && end - quote === 2)) return [n, false];
    return [end, true];
  }
  if (source.startsWith("/*", i)) {
    const close = source.indexOf("*/", i + 2);
    return close >= 0 ? [close + 2, false] : [n, false];
  }
  if (source[i] === "#" || source.startsWith("//", i) || source.startsWith("--", i)) {
    const nl = source.indexOf("\n", i);
    return nl >= 0 ? [nl, false] : [n, false];
  }
  return [i, false];
}

/** Splits `source` into the statements the stream compiles and the fragment after them. */
export function splitCompleteStatements(source: string): [string, string] {
  let depth = 0;
  let hasToken = false;
  let sawEquals = false;
  let hasRhs = false;
  let rhsClosed = false;
  let lastComplete = 0;
  const reset = (pos: number) => {
    hasToken = false;
    sawEquals = false;
    hasRhs = false;
    rhsClosed = false;
    lastComplete = pos;
  };
  const n = source.length;
  for (let i = 0; i < n; ) {
    const [next, closedString] = stepStringOrComment(source, i, n);
    if (next > i) {
      if (closedString && depth === 0 && sawEquals) {
        hasRhs = true;
        rhsClosed = true;
        lastComplete = next;
      }
      i = next;
      continue;
    }
    const ch = source[i] as string;
    if (ch === "(" || ch === "[" || ch === "{") {
      depth += 1;
      hasToken = true;
      if (sawEquals) {
        hasRhs = true;
        rhsClosed = false;
      }
    } else if (ch === ")" || ch === "]" || ch === "}") {
      if (depth > 0) {
        depth -= 1;
        if (depth === 0 && (sawEquals || hasToken)) {
          hasRhs = true;
          rhsClosed = true;
          lastComplete = i + 1;
        }
      }
    } else if (depth === 0 && (ch === "\n" || ch === ";")) {
      if (rhsClosed || (sawEquals && hasRhs)) reset(i + 1);
      else if (!hasToken) lastComplete = i + 1;
    } else if (!/\s/.test(ch)) {
      hasToken = true;
      if (depth === 0 && ch === "=" && source[i + 1] !== "=") sawEquals = true;
      else if (depth === 0 && sawEquals) hasRhs = true;
    }
    i += 1;
  }
  return [source.slice(0, lastComplete), source.slice(lastComplete)];
}

/** `fragment` with an unclosed string closed, then its open brackets, or `undefined` when no string is open. */
export function closeOpenString(fragment: string) {
  const n = fragment.length;
  const closers: string[] = [];
  for (let i = 0; i < n; ) {
    const raw = isRawStringStart(fragment, i, n);
    if (raw || fragment[i] === '"') {
      const quote = raw ? i + 1 : i;
      const delim = fragment.startsWith('"""', quote) ? '"""' : '"';
      const end = scanDoubleQuoted(fragment, quote, n, raw);
      if (end === undefined) return `${fragment}${delim}${closers.reverse().join("")}`;
      i = end;
      continue;
    }
    const [next] = stepStringOrComment(fragment, i, n);
    if (next > i) {
      i = next;
      continue;
    }
    const ch = fragment[i] as string;
    const closer = { "(": ")", "[": "]", "{": "}" }[ch];
    if (closer) closers.push(closer);
    else if (")]}".includes(ch)) closers.pop();
    i += 1;
  }
  return undefined;
}
