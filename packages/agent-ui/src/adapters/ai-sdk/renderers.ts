// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { UIDataTypes, UIMessage } from "ai";
import type { DiffFile, StepStatus } from "../../types/index.js";
import type { ChatActions, ToolView } from "./chat.js";
import type { ToolCallOf, ToolInputOf, ToolName, ToolOutputOf, ToolRendererProps } from "./types.js";

/** How `terminalTool` reads a call: each function gets the typed input or output. */
export interface TerminalToolMap<UI extends UIMessage = UIMessage, Name extends ToolName<UI> = ToolName<UI>> {
  /** The command, from the input. It's partial while the input streams. */
  command: (input: ToolInputOf<UI, Name>) => string | undefined;
  /** What the command printed, ANSI escapes included, from the output. Without it, a failed call shows its error. */
  output?: (output: ToolOutputOf<UI, Name>) => string | undefined;
  /** The command's exit code, from the final output. A code other than 0 shows "Exit N". */
  exitCode?: (output: ToolOutputOf<UI, Name>) => number | undefined;
}

/** How `diffTool` reads a call: a `patch`, or `before` and `after`, and the file's `path`, from the input. */
export interface DiffToolMap<UI extends UIMessage = UIMessage, Name extends ToolName<UI> = ToolName<UI>> {
  /** The file's path. Nothing shows until there is one. */
  path: (input: ToolInputOf<UI, Name>) => string | undefined;
  /** A unified diff of the file, as `git diff` writes it. */
  patch?: (input: ToolInputOf<UI, Name>) => string | undefined;
  /** The file before the change, in place of `patch`. */
  before?: (input: ToolInputOf<UI, Name>) => string | undefined;
  /** The file after the change, in place of `patch`. */
  after?: (input: ToolInputOf<UI, Name>) => string | undefined;
}

/**
 * How one tool shows, by name: every key is optional, and a tool without a renderer is a Tool with its input and
 * output as code. `render` wins, then `terminal` or `diff`, then `output`. `Node` is the layer's own: a React or Solid
 * element, a Vue render result, a Svelte snippet's, or a DOM element or text. Renderers are called as functions, so
 * keep hooks in the components they return.
 */
export interface ToolRenderer<
  UI extends UIMessage = UIMessage,
  Name extends ToolName<UI> = ToolName<UI>,
  Node = unknown,
> extends ToolView<UI, Name> {
  /** Replaces Tool's output with your own, once there's output. Tool keeps its header, input, approval and status. */
  output?: (props: ToolRendererProps<UI, Name>) => Node;
  /** Replaces the whole Tool with your own. It offers Approve and Deny through its props, not Always allow. */
  render?: (props: ToolRendererProps<UI, Name>) => Node;
  /** `"danger"` makes Approve a danger button and leaves out Always allow. */
  risk?: "danger";
  /** What could go wrong, shown above the approval's choices. Wins over the policy's reason. */
  riskText?: string;
  /** Shows the call as a Terminal. Set by `terminalTool`. */
  terminal?: TerminalToolMap<UI, Name>;
  /** Shows the call's file as a Diff inside Tool. Set by `diffTool`. */
  diff?: DiffToolMap<UI, Name>;
}

/** Renderers by tool name. A name the chat's tools don't have is a type error. */
export type ToolRenderers<UI extends UIMessage = UIMessage, Node = unknown> = {
  [Name in ToolName<UI>]?: ToolRenderer<UI, Name, Node>;
};

/**
 * Types a renderer for each of the chat's tools, by name: `defineToolRenderers<ChatMessage>()({ read_file: … })`.
 * Each renderer reads its tool's typed input and output, and a name the chat's tools don't have is a type error.
 * Each layer's `ai-chat` exports it with its own `Node`.
 */
export function defineToolRenderers<UI extends UIMessage, Node = unknown>() {
  return <const R extends ToolRenderers<UI, Node>>(
    renderers: R & { [Extra in Exclude<keyof R, ToolName<UI>>]: never },
  ): R => renderers;
}

type Shared<UI extends UIMessage, Name extends ToolName<UI>> = Pick<
  ToolRenderer<UI, Name>,
  "heading" | "hidden" | "always" | "risk" | "riskText"
>;

/**
 * Shows a tool as a Terminal: its command as the title, then what it printed and its exit code. While the call waits
 * for approval, Terminal asks "Run `cmd`?".
 */
export function terminalTool<UI extends UIMessage, Name extends ToolName<UI>, Node>({
  command,
  output,
  exitCode,
  ...rest
}: TerminalToolMap<UI, Name> & Shared<UI, Name>): ToolRenderer<UI, Name, Node> {
  const terminal: TerminalToolMap<UI, Name> = { command };
  if (output) terminal.output = output;
  if (exitCode) terminal.exitCode = exitCode;
  return { ...rest, terminal };
}

/** Shows a tool's file as a Diff inside Tool, which keeps its title, status and approval. */
export function diffTool<UI extends UIMessage, Name extends ToolName<UI>, Node>({
  path,
  patch,
  before,
  after,
  ...rest
}: DiffToolMap<UI, Name> & Shared<UI, Name>): ToolRenderer<UI, Name, Node> {
  const diff: DiffToolMap<UI, Name> = { path };
  if (patch) diff.patch = patch;
  if (before) diff.before = before;
  if (after) diff.after = after;
  return { ...rest, diff };
}

type DataOf<UI extends UIMessage> =
  UI extends UIMessage<unknown, infer Data extends UIDataTypes> ? Data : UIDataTypes;

/** What a `data` renderer gets. */
export interface DataRendererProps<Data = unknown> {
  /** The part's place in the chat, `<message id>:<index>`, steady while the part updates. */
  id: string;
  /** The part's data, typed from the message type's data parts. */
  data: Data;
}

/** Renderers for `data-*` parts by name, without the `data-` prefix, typed from the chat's data parts. */
export type DataRenderers<UI extends UIMessage = UIMessage, Node = unknown> = {
  [Name in keyof DataOf<UI> & string]?: (props: DataRendererProps<DataOf<UI>[Name]>) => Node;
};

type ToolStep = { status: StepStatus; call: ToolCallOf<UIMessage> };

/** A renderer's props for one call, with Approve and Deny wired to the chat. */
export function toolRendererProps<UI extends UIMessage, Name extends ToolName<UI>>(
  { call, status }: ToolStep,
  actions: ChatActions,
): ToolRendererProps<UI, Name> {
  const { approval } = call;
  // An expired or answered request takes no decision, as Confirmation offers none.
  const open = approval?.state === "requested" || approval?.state === "submit-failed";
  return {
    call: call as never,
    input: (call.input.value ?? {}) as never,
    output: call.output?.value as never,
    status,
    approval,
    approve: async () => {
      if (open) await actions.approve(approval);
    },
    deny: async (reason) => {
      if (open) await actions.deny(approval, { reason });
    },
    answer: (output) => actions.answer(call.toolCallId, output),
    answerError: (errorText) => actions.answerError(call.toolCallId, errorText),
  };
}

/**
 * Terminal's `command`, `output`, `exitCode` and `status` for a call. A failed call's error shows as its output, and
 * an exit code other than 0 makes the status `error`, so it reads "Exit 1".
 */
export function terminalProps(
  map: TerminalToolMap,
  { call, status }: ToolStep,
  error?: { message: string },
): { command: string; output: string; exitCode: number | undefined; status: StepStatus } {
  const output = call.output?.value;
  // Preliminary output is still streaming, so its exit code isn't final.
  const exitCode = call.output?.state === "available" ? map.exitCode?.(output as never) : undefined;
  return {
    command: map.command((call.input.value ?? {}) as never) ?? "",
    output: (output !== undefined ? map.output?.(output as never) : error?.message) ?? "",
    exitCode,
    status: exitCode === undefined ? status : exitCode === 0 ? "complete" : "error",
  };
}

/** Diff's `files` for a call: one file, streaming while its input does. Empty until the input has a path. */
export function diffFiles(map: DiffToolMap, { call }: ToolStep): DiffFile[] {
  const input = (call.input.value ?? {}) as never;
  const path = map.path(input);
  if (!path) return [];
  const file: DiffFile = { path, streaming: call.input.state === "streaming" };
  const patch = map.patch?.(input);
  const before = map.before?.(input);
  const after = map.after?.(input);
  if (patch !== undefined) file.patch = patch;
  if (before !== undefined) file.before = before;
  if (after !== undefined) file.after = after;
  return [file];
}
