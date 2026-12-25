export type DetailsTag =
  | { type: "open"; open: boolean; raw: string }
  | { type: "summary"; words: string; raw: string }
  | { type: "summary-end"; raw: string }
  | { type: "close"; raw: string }
  | { type: "text"; raw: string };

// Attributes stop at the next `<` outside quotes, which keeps a run of unclosed tags linear.
const attributes = `(?:"[^"]*"|'[^']*'|[^"'<>])*`;
// What a tag may be written inside comes before the tags: comments, preformatted elements, code, and last any other
// tag, for its attributes.
const tags = new RegExp(
  [
    "<!--[\\s\\S]*?(?:-->|$)",
    "<(pre|script|style|textarea)(?=[\\s>])[\\s\\S]*?(?:</\\1\\s*>|$)",
    "(`+|~{3,})[\\s\\S]*?\\2",
    `(<details(?=[\\s>])${attributes}>)`,
    "(</details\\s*>)",
    `(<summary(?=[\\s>])${attributes}>)([\\s\\S]*?)(?:</summary\\s*>|$)`,
    "(</summary\\s*>)",
    `<[a-z]${attributes}>`,
  ].join("|"),
  "gi",
);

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
      const names = open.replace(/"[^"]*"|'[^']*'/g, "");
      found.push({ type: "open", open: /\sopen(?=[\s=>])/i.test(names), raw });
    } else if (summary) found.push({ type: "summary", words, raw });
    else found.push({ type: close ? "close" : "summary-end", raw });
  }
  if (read > 0) found.push({ type: "text", raw: html.slice(read) });
  return found.filter((tag) => tag.type !== "text" || tag.raw.trim());
}
