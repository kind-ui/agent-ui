import type { Label, LabelDefinition } from "../messages.js";

/** Markdown's words (`messages.markdown`). */
export type MarkdownMessages = {
  /** Names each code block. */
  code: Label;
  /** Names each table. */
  table: Label;
};

export const MARKDOWN_MESSAGES: LabelDefinition<MarkdownMessages> = {
  name: "markdown",
  defaults: { code: "Code", table: "Table" },
};
