const opening = /^<details(?=[\s>])/i;
const closing = /^<\/details\s*>/i;
const summary = /^<summary(?:\s[^>]*)?>([\s\S]*?)(?:<\/summary\s*>|$)/i;
const tags = /(<details(?:\s[^>]*)?>|<\/details\s*>|<summary(?:\s[^>]*)?>[\s\S]*?(?:<\/summary\s*>|$))/i;
const startsWithTag = /^\s*<\/?(?:details|summary)(?=[\s>])/i;
// Tags models put around a summary's words. Their words stay; every other tag shows as text, as it does elsewhere.
const formatting = /<\/?(?:b|strong|i|em|u|code|span|p|h[1-6])(?:\s[^>]*)?>/gi;

export type DetailsPiece =
  | { type: "open"; open: boolean; raw: string }
  | { type: "summary"; value: string; raw: string }
  | { type: "close"; raw: string }
  | { type: "text"; raw: string };

/** Reads an HTML block that starts with a `<details>`, `<summary>` or `</details>` tag. Any other block reads as none. */
export function detailsPieces(html: string): DetailsPiece[] {
  if (!startsWithTag.test(html)) return [];
  return html.split(tags).flatMap((raw): DetailsPiece[] => {
    if (!raw.trim()) return [];
    if (opening.test(raw)) return [{ type: "open", open: /\sopen(?=[\s=>])/i.test(raw), raw }];
    if (closing.test(raw)) return [{ type: "close", raw }];
    const words = summary.exec(raw)?.[1];
    if (words === undefined) return [{ type: "text", raw }];
    return [{ type: "summary", value: words.replace(formatting, "").trim(), raw }];
  });
}

/** How many `<details>` are open after `html`, given how many were before it. */
export function detailsDepth(html: string, depth: number): number {
  return detailsPieces(html).reduce((open, { type }) => {
    if (type === "open") return open + 1;
    return type === "close" ? Math.max(0, open - 1) : open;
  }, depth);
}
