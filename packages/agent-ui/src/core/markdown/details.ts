export type DetailsTag =
  | { type: "open"; open: boolean; raw: string }
  | { type: "summary"; words: string; raw: string }
  | { type: "summary-end"; raw: string }
  | { type: "close"; raw: string }
  | { type: "text"; raw: string };

// Comments, preformatted elements and code spans come first, so a tag written inside one isn't read as a tag. An
// attribute list stops at the next `<`, which keeps a run of unclosed tags linear.
const tags =
  /<!--[\s\S]*?(?:-->|$)|<(pre|script|style|textarea)(?=[\s>])[\s\S]*?(?:<\/\1\s*>|$)|(`+)[\s\S]*?\2|(<details(?:\s[^<>]*)?>)|(<\/details\s*>)|(<summary(?:\s[^<>]*)?>)([\s\S]*?)(?:<\/summary\s*>|$)|(<\/summary\s*>)/gi;

/** An HTML block's `<details>` and `<summary>` tags and the text around them. Nothing for a block without either. */
export function detailsTags(html: string): DetailsTag[] {
  const found: DetailsTag[] = [];
  let read = 0;
  for (const match of html.matchAll(tags)) {
    const [raw, , , open, close, summary, words = "", summaryEnd] = match;
    if (!open && !close && !summary && !summaryEnd) continue;
    found.push({ type: "text", raw: html.slice(read, match.index) });
    read = match.index + raw.length;
    if (open) {
      const attributes = open.replace(/"[^"]*"|'[^']*'/g, "");
      found.push({ type: "open", open: /\sopen(?=[\s=>])/i.test(attributes), raw });
    } else if (summary) found.push({ type: "summary", words, raw });
    else found.push({ type: close ? "close" : "summary-end", raw });
  }
  if (read > 0) found.push({ type: "text", raw: html.slice(read) });
  return found.filter((tag) => tag.type !== "text" || tag.raw.trim());
}
