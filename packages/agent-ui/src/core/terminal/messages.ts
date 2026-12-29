import type { Label, LabelDefinition } from "../messages.js";

/** Terminal's words (`messages.terminal`). */
export type TerminalMessages = {
  /** The output's status line while the host loads it. */
  loadingOutput: Label;
  /** The status line once loading failed, without an `outputError`. */
  outputError: Label;
  /** The status line when the host cut the output short. */
  outputTruncated: Label;
  /** The approve button, without an `approveLabel`. */
  run: Label;
  /** The title while the approval waits: `{command}` shows as code. */
  runCommand: Label<{ command: string }>;
  /** The title while the approval waits on a command that has no text. */
  runThisCommand: Label;
  /** Shown before the duration for an exit code other than 0. */
  exit: Label<{ code: string }>;
  /** Announced when the command fails with an exit code. */
  failed: Label<{ title: string; code: string }>;
  /** Names the Copy button. */
  copyOutput: Label;
  /** Names the output without a title. */
  output: Label;
  /** Names the output of the command or `label`. */
  titledOutput: Label<{ title: string }>;
  /** Shown while the reader has scrolled away from the end. */
  jumpToLatest: Label;
  /** Names the grip that resizes the output. */
  resizeOutput: Label;
};

export const TERMINAL_MESSAGES: LabelDefinition<TerminalMessages> = {
  name: "terminal",
  defaults: {
    loadingOutput: "Loading output…",
    outputError: "Output couldn’t be loaded.",
    outputTruncated: "Output truncated.",
    run: "Run",
    runCommand: "Run {command}?",
    runThisCommand: "Run this command?",
    exit: "Exit {code}",
    failed: "{title} failed, exit code {code}",
    copyOutput: "Copy output",
    output: "Output",
    titledOutput: "{title} output",
    jumpToLatest: "Jump to latest",
    resizeOutput: "Resize output",
  },
};
