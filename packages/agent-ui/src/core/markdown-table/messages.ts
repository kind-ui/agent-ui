import { COPY_MESSAGES, type CopyMessages } from "../clipboard.js";
import type { Label, LabelDefinition } from "../messages.js";

/** Markdown Table's words (`messages.markdownTable`), with the copy words it shares. */
export type MarkdownTableMessages = CopyMessages & {
  copyTable: Label;
  /** Names the formats menu. */
  copyAs: Label;
  copyAsMarkdown: Label;
  copyAsCsv: Label;
  copyAsHtml: Label;
};

export const MARKDOWN_TABLE_MESSAGES: LabelDefinition<MarkdownTableMessages> = {
  name: "markdownTable",
  shared: ["copy"],
  defaults: {
    ...COPY_MESSAGES,
    copyTable: "Copy table",
    copyAs: "Copy as",
    copyAsMarkdown: "Copy as Markdown",
    copyAsCsv: "Copy as CSV",
    copyAsHtml: "Copy as HTML",
  },
};
