# Markdown expert: decisions

What is already decided, and what is known and open. The expert never re-raises a **Settled** item as a finding.

Last reviewed: `25fcfeb9`

## Settled

- Everything in AGENTS.md "UI SDK API notes".
- **Details (Wave 13):** text left in the HTML block, without a blank line after the summary, is parsed as Markdown on its own, which GitHub shows raw; references there don't see the document's definitions. A summary reads as one line of inline Markdown: formatting tags are dropped outside code, and its links keep only their words, since it renders in a button. A `</details>` in an HTML block that starts with another tag (`<br>`) still closes.
- **Tests compare streamed details with a one-shot parse at every length.**
- **A streaming table, list or code block parses only its last row, item or line** (`extend.ts`). `remend` still repairs the whole open block first, and anything not provably equal gets a full parse: earlier text that changed, `]:` in a table or list, a tail that reads as another kind of node, or a fence that closed. `stats().characters` guards the cost, since `parses` counts calls, not size.

## Known and open (don't report again, check whether fixed)

- **A late link definition still replaces blocks that were final:** the document becomes one block so references resolve. Keeping identity needs definitions resolved across blocks (spec §6 decision). Footnotes no longer do this.
- **An unclosed fence loses trailing blank lines on the final `set(…, false)`**, because of the trailing-newline trim. Skip the trim for the last block when not streaming.
- **A footnote reference followed by `(url)` renders as a link once split**, where a one-shot parse shows `[^1]` then an autolink. Rendering only (the URL is sanitized); documented in spec §6.
- **Tests compare most syntax with a one-shot parse only at the end.** Streamed tables, lists, fences and details are compared at every step.
- **An unclosed `<details>` can keep `final: false` inside after the last `set(…, false)`**, where a fresh parse gives `true`: `engine.ts` reuses the previous node when the flow is unchanged. `"<details>- b\n-->"` in chunks `"<"`, `"det"`, `"ails>- b\n-->"` shows it. The rendered HTML is the same.

## Resolved

- **`sanitizeUrl` is exported from `core/markdown` for Sources (Wave 4 Task 2)**; its comment now says it returns null and leaves the fallback to the caller. Not on the public `./core` surface.
- **Definition syntax inside code made the document one block.** Fixed: the lexer's `tokens.links` decides, which skips code.
- **A late footnote replaced final blocks.** Fixed: footnotes no longer keep the document one block (spec §6 updated). A `Tokenizer` override stops marked taking `[^x]: word` as a link definition, so a streamed definition never collapses the document, and an indented continuation joins its definition.

## Revisit

Nothing yet.
