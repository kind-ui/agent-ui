import {
  createCssVariablesTheme,
  createHighlighterCore,
  type GrammarState,
  type HighlighterCore,
} from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { bundledLanguages } from "shiki/langs";
import type { Token } from "./code-block.js";

const THEME = createCssVariablesTheme({ variablePrefix: "--kind-syntax-" });
// A minified line can take seconds to tokenize, so past this a line stays plain.
const MAX_LINE_LENGTH = 5000;
const MAX_ENTRIES = 200;
// Source characters; tokens take a few times that in memory.
const MAX_CHARACTERS = 5_000_000;

type Entry = {
  language: string;
  /** Loading a grammar that another embeds rebuilds that one, and a state from the old one throws. */
  grammar: ReturnType<HighlighterCore["getLanguage"]>;
  code: string;
  tokens: Token[];
  /** How much of `code` is complete lines, the tokens for them, and the grammar state after them. */
  done: number;
  kept: number;
  state: GrammarState | undefined;
};

let highlighter: Promise<HighlighterCore> | undefined;
const grammars = new Map<string, Promise<void>>();
// Least recently used first.
const cache = new Set<Entry>();
let characters = 0;

async function load(language: keyof typeof bundledLanguages): Promise<HighlighterCore> {
  highlighter ??= createHighlighterCore({
    themes: [THEME],
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });
  const loaded = await highlighter;
  let grammar = grammars.get(language);
  if (!grammar) {
    grammar = loaded.loadLanguage(bundledLanguages[language]);
    grammars.set(language, grammar);
    grammar.catch(() => grammars.delete(language));
  }
  await grammar;
  return loaded;
}

// `codeToTokens` leaves line breaks out; they're kept from the source, so the contents still join to it.
function append(
  tokens: Token[],
  highlighter: HighlighterCore,
  language: string,
  code: string,
  state: GrammarState | undefined,
): GrammarState | undefined {
  const result = highlighter.codeToTokens(code, {
    lang: language,
    theme: THEME.name as string,
    tokenizeMaxLineLength: MAX_LINE_LENGTH,
    // The default 500 ms per line includes compiling a cold grammar's patterns, and a line cut short would be cached.
    tokenizeTimeLimit: 0,
    ...(state ? { grammarState: state } : {}),
  });
  let end = 0;
  for (const line of result.tokens) {
    for (const { content, offset, color, fontStyle = 0 } of line) {
      if (offset > end) tokens.push({ content: code.slice(end, offset) });
      const token: Token = { content };
      if (color && color !== result.fg) token.color = color;
      if (fontStyle & 1) token.fontStyle = "italic";
      else if (fontStyle & 2) token.fontStyle = "bold";
      tokens.push(token);
      end = offset + content.length;
    }
  }
  if (end < code.length) tokens.push({ content: code.slice(end) });
  return result.grammarState;
}

// The cached entry `code` grew out of: the code itself, or the longest start of it, as a stream passes.
function find(language: string, grammar: Entry["grammar"], code: string): Entry | undefined {
  let best: Entry | undefined;
  for (const entry of cache) {
    if (entry.language !== language || entry.grammar !== grammar || !code.startsWith(entry.code)) continue;
    if (!best || entry.code.length > best.code.length) best = entry;
  }
  return best;
}

function remember(entry: Entry, replaced: Entry | undefined): void {
  if (replaced && cache.delete(replaced)) characters -= replaced.code.length;
  cache.add(entry);
  characters += entry.code.length;
  for (const oldest of cache) {
    // An entry over the limit by itself stays, so a huge stream still resumes from it.
    if (oldest === entry || (cache.size <= MAX_ENTRIES && characters <= MAX_CHARACTERS)) break;
    cache.delete(oldest);
    characters -= oldest.code.length;
  }
}

/** Only the last line is tokenized again as code streams in: the lines before it keep their tokens. */
export async function tokenize(code: string, language = ""): Promise<Token[]> {
  const name = language.toLowerCase();
  if (!Object.hasOwn(bundledLanguages, name)) return [{ content: code }];
  const highlighter = await load(name as keyof typeof bundledLanguages);
  const grammar = highlighter.getLanguage(name);

  const previous = find(name, grammar, code);
  if (previous?.code === code) {
    remember(previous, previous);
    return previous.tokens;
  }

  let done = previous?.done ?? 0;
  let state = previous?.state;
  const tokens = previous?.tokens.slice(0, previous.kept) ?? [];
  const last = code.lastIndexOf("\n") + 1;
  if (last > done) {
    const lines = code.slice(done, last).replace(/\r?\n$/, "");
    state = append(tokens, highlighter, name, lines, state);
    tokens.push({ content: code.slice(done + lines.length, last) });
    done = last;
  }
  const kept = tokens.length;
  if (code.length > done) append(tokens, highlighter, name, code.slice(done), state);

  remember({ language: name, grammar, code, tokens, done, kept, state }, previous);
  return tokens;
}
