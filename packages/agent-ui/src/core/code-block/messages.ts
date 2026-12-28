import { COPY_MESSAGES, type CopyMessages } from "../clipboard.js";
import { FULL_SCREEN_MESSAGES, type FullScreenMessages } from "../full-screen.js";
import type { Label, LabelDefinition } from "../messages.js";

/** Code Block's words (`messages.codeBlock`), with the copy and full screen words it shares. */
export type CodeBlockMessages = CopyMessages &
  FullScreenMessages & {
    copyCode: Label;
    wrapLines: Label;
    showCode: Label;
    /** The drawn diagram's name. */
    diagram: Label;
    /** Beside the language when a diagram couldn't be drawn. */
    diagramFailed: Label;
    /** Announced when a diagram couldn't be drawn. */
    diagramFailedAnnouncement: Label;
    /** Draws a diagram that failed again. */
    retry: Label;
  };

export const CODE_BLOCK_MESSAGES: LabelDefinition<CodeBlockMessages> = {
  name: "codeBlock",
  shared: ["copy", "fullScreen"],
  defaults: {
    ...COPY_MESSAGES,
    ...FULL_SCREEN_MESSAGES,
    copyCode: "Copy code",
    wrapLines: "Wrap lines",
    showCode: "Show code",
    diagram: "Diagram",
    diagramFailed: "Diagram couldn't render",
    diagramFailedAnnouncement: "Diagram couldn't render. Showing source code.",
    retry: "Retry",
  },
};
