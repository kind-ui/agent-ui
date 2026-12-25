import { cellsToText } from "@ui-sdk/core";
import { sanitizeUrl } from "../markdown/url.js";

export type MarkdownTableFormat = "markdown" | "csv" | "html";

const kept = new Set(["align", "alt", "colspan", "href", "rowspan", "scope", "src", "title"]);

/** The table as it reads: controls give way to what they hold, a formula to its TeX, and only content attributes stay. */
function plainTable(table: HTMLTableElement): HTMLTableElement {
  const copy = table.cloneNode(true) as HTMLTableElement;
  for (const math of copy.querySelectorAll("[data-slot='kind-markdown-math']")) {
    math.replaceWith(math.querySelector("annotation")?.textContent ?? math.textContent ?? "");
  }
  for (const embed of copy.querySelectorAll("embed, iframe, object, script, style, template")) embed.remove();
  for (const button of copy.querySelectorAll("button")) button.replaceWith(...button.childNodes);
  for (const cell of copy.querySelectorAll<HTMLElement>("[data-align]")) {
    cell.setAttribute("align", cell.dataset.align ?? "");
  }
  for (const el of [copy, ...copy.querySelectorAll("*")]) {
    for (const name of el.getAttributeNames()) if (!kept.has(name)) el.removeAttribute(name);
    // A host's own link or image may hold a URL Markdown would have refused.
    for (const name of ["href", "src"]) {
      if (sanitizeUrl(el.getAttribute(name) ?? "") === null) el.removeAttribute(name);
    }
  }
  return copy;
}

const cellsOf = (table: HTMLTableElement) =>
  [...table.rows].map((row) => [...row.cells].map((cell) => cell.textContent?.trim() ?? ""));

// RFC 4180: a cell holding a comma, quote or line break is quoted, its quotes doubled.
const csvCell = (cell: string) => (/[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell);

const markdownRow = (cells: string[]) =>
  `| ${cells.map((cell) => cell.replace(/[\\`*_[\]<>~|]/g, "\\$&").replace(/\s+/g, " ")).join(" | ")} |`;

function toMarkdown(rows: string[][]): string {
  const [head = [], ...body] = rows;
  return [head, head.map(() => "---"), ...body].map(markdownRow).join("\n");
}

/** What a copy writes: plain text, with `html` beside it for apps that paste a table as one. */
export function tableCopy(
  table: HTMLTableElement,
  format: MarkdownTableFormat | undefined,
  markdown: string | undefined,
): { text: string; html?: string } {
  const plain = plainTable(table);
  switch (format) {
    case "html": {
      // Svelte and Vue leave placeholder comments between nodes.
      const html = plain.outerHTML.replace(/<!--.*?-->/gs, "");
      return { text: html, html };
    }
    case "csv":
      return {
        text: cellsOf(plain)
          .map((row) => row.map(csvCell).join(","))
          .join("\r\n"),
      };
    case "markdown":
      return { text: markdown ?? toMarkdown(cellsOf(plain)) };
    default:
      return { text: cellsToText(cellsOf(plain)) };
  }
}
