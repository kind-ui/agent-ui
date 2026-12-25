// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { UIDataTypes, UIMessage } from "ai";
import type { Answers, DiffFile, PlanItem, Question, StepStatus, ToolCall } from "../../types/index.js";
import type { ChatActions, ToolView } from "./chat.js";
import { type FileSearchMatch, fileSearchMarkdown } from "./file-search.js";
import { fromUIMessagePart } from "./parts.js";
import type {
  ChatViewPart,
  ToolCallOf,
  ToolInputOf,
  ToolName,
  ToolOutputOf,
  ToolRendererProps,
} from "./types.js";

/** How `terminalTool` reads a call: each function gets the typed input or output. */
export interface TerminalToolMap<UI extends UIMessage = UIMessage, Name extends ToolName<UI> = ToolName<UI>> {
  /** The command, from the input. It's partial while the input streams. */
  command: (input: ToolInputOf<UI, Name>) => string | undefined;
  /** What the command printed, ANSI escapes included, from the output. Without it, a failed call shows its error. */
  output?: (output: ToolOutputOf<UI, Name>) => string | undefined;
  /** The command's exit code, from the final output. A code other than 0 shows "Exit N". */
  exitCode?: (output: ToolOutputOf<UI, Name>) => number | undefined;
  /**
   * Adds a grip under the output. The height a person picks is kept per call for the page's life, so a terminal
   * that scrolls out of the virtualized conversation and back, or whose thread is opened again, keeps it.
   */
  resizable?: boolean;
}

// Each resizable call's output height, for the page's life, as Conversation keeps each chat's scroll position.
const terminalHeights = new Map<string, number>();
const keepHeight = new Map<string, (height: number) => void>();
const heightKeeper = (id: string) => {
  let keep = keepHeight.get(id);
  if (!keep) {
    keep = (height) => terminalHeights.set(id, height);
    keepHeight.set(id, keep);
  }
  return keep;
};

/**
 * How `diffTool` reads a call: a `patch`, or `before` and `after`, and the file's `path`, from the input; or `files`
 * for a change to several.
 */
export interface DiffToolMap<UI extends UIMessage = UIMessage, Name extends ToolName<UI> = ToolName<UI>> {
  /** The file's path. Nothing shows until there is one. */
  path?: (input: ToolInputOf<UI, Name>) => string | undefined;
  /** Every file the call changes, in place of `path`, `patch`, `before` and `after`. */
  files?: (input: ToolInputOf<UI, Name>) => DiffFile[] | undefined;
  /** A unified diff of the file, as `git diff` writes it. */
  patch?: (input: ToolInputOf<UI, Name>) => string | undefined;
  /** The file before the change, in place of `patch`. */
  before?: (input: ToolInputOf<UI, Name>) => string | undefined;
  /** The file after the change, in place of `patch`. */
  after?: (input: ToolInputOf<UI, Name>) => string | undefined;
}

/**
 * How `planTool` reads a call: its steps, from the input. When the message calls the tool again, as an agent does
 * each time a step changes, only the newest call shows as a Plan; earlier ones are one line titled by `heading`.
 */
export interface PlanToolMap<UI extends UIMessage = UIMessage, Name extends ToolName<UI> = ToolName<UI>> {
  /** The plan's steps so far. `undefined` once the input is whole shows the call as a Tool. */
  items: (input: ToolInputOf<UI, Name>) => PlanItem[] | undefined;
  /** The plan's title. Defaults to "Plan". */
  label?: (input: ToolInputOf<UI, Name>) => string | undefined;
}

/** How `subagentTool` reads a call. An output that's a `UIMessage`, as a subagent's preliminary output is, shows nested. */
export interface SubagentToolMap<UI extends UIMessage = UIMessage, Name extends ToolName<UI> = ToolName<UI>> {
  /** What the subagent was asked to do, its title. */
  label?: (input: ToolInputOf<UI, Name>) => string | undefined;
  /** The subagent's name or type, shown with its avatar's initials. */
  agentName?: (input: ToolInputOf<UI, Name>) => string | undefined;
  /** Its answer as Markdown, from an output that isn't a `UIMessage`. */
  result?: (output: ToolOutputOf<UI, Name>) => string | undefined;
}

/** How `questionTool` reads a client tool that asks the person: its questions, and the output their answers make. */
export interface QuestionToolMap<UI extends UIMessage = UIMessage, Name extends ToolName<UI> = ToolName<UI>> {
  /** The questions so far. `undefined` once the input is whole shows the call as a Tool. */
  questions: (input: ToolInputOf<UI, Name>) => Question[] | undefined;
  /** The tool's output for the person's answers, which `addToolOutput` sends. */
  answer: (answers: Answers, input: ToolInputOf<UI, Name>) => ToolOutputOf<UI, Name>;
  /** The tool's output for Skip. Without it there's no Skip. */
  skip?: (input: ToolInputOf<UI, Name>) => ToolOutputOf<UI, Name>;
  /** The answers an output records, shown in the form's place. `{}` reads "Skipped". */
  answers: (output: ToolOutputOf<UI, Name>, input: ToolInputOf<UI, Name>) => Answers | undefined;
}

/** How `rowTool` reads a call it shows as one line: its title, from `heading`, and what opens under it. */
export interface RowToolMap<UI extends UIMessage = UIMessage, Name extends ToolName<UI> = ToolName<UI>> {
  /** Markdown shown when the row opens. Without it the row doesn't open. */
  detail?: (output: ToolOutputOf<UI, Name>) => string | undefined;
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
  /**
   * What the call made, like a written document, shown at the end of the message rather than inside the tool, so a
   * folded turn doesn't hide it. Return nothing to show none.
   */
  artifact?: (props: ToolRendererProps<UI, Name>) => Node;
  /**
   * Runs a failed call again: the Tool offers Retry beside its error while set. The AI SDK has no way to run one
   * settled call again, so this is yours: run the tool, then write its new output into the message with the chat's
   * `setMessages`. Retry stays unavailable while a returned promise is pending.
   */
  retry?: (props: ToolRendererProps<UI, Name>) => unknown;
  /** `"danger"` makes Approve a danger button and leaves out Always allow. */
  risk?: "danger";
  /** What could go wrong, shown above the approval's choices. Wins over the policy's reason. */
  riskText?: string;
  /** Shows the call as a Terminal. Set by `terminalTool`. */
  terminal?: TerminalToolMap<UI, Name>;
  /** Shows the call's file as a Diff inside Tool. Set by `diffTool`. */
  diff?: DiffToolMap<UI, Name>;
  /** Shows grouped matches inside Tool. Set by `fileSearchTool`. */
  fileSearch?: FileSearchToolMap<UI, Name>;
  /** Shows the call as a Plan. Set by `planTool`. */
  plan?: PlanToolMap<UI, Name>;
  /** Shows the call as a Subagent. Set by `subagentTool`. */
  subagent?: SubagentToolMap<UI, Name>;
  /** Shows the call as a Question the person answers. Set by `questionTool`. */
  question?: QuestionToolMap<UI, Name>;
  /** Shows the call as one line. Set by `rowTool`. */
  row?: RowToolMap<UI, Name>;
}

/** Renderers by tool name. A name the chat's tools don't have is a type error. */
export type ToolRenderers<UI extends UIMessage = UIMessage, Node = unknown> = {
  [Name in ToolName<UI>]?: ToolRenderer<UI, Name, Node>;
};

/** Renderers for dynamic tools by name, which aren't in the chat's tool types, like a coding agent's `fileChange`. */
export type DynamicToolRenderers<Node = unknown> = Record<
  string,
  ToolRenderer<UIMessage, string, Node> | undefined
>;

/**
 * Types a renderer for each of the chat's tools, by name: `defineToolRenderers<ChatMessage>()({ read_file: … })`.
 * Each renderer reads its tool's typed input and output, and a name the chat's tools don't have is a type error.
 * Each layer's `ai-sdk-chat` exports it with its own `Node`.
 */
export function defineToolRenderers<UI extends UIMessage, Node = unknown>() {
  return <const R extends ToolRenderers<UI, Node>>(
    renderers: R & { [Extra in Exclude<keyof R, ToolName<UI>>]: never },
  ): R => renderers;
}

type Shared<UI extends UIMessage, Name extends ToolName<UI>> = Pick<
  ToolRenderer<UI, Name>,
  "heading" | "hidden" | "always" | "risk" | "riskText" | "summary"
>;

export type FileSearchToolMap<UI extends UIMessage, Name extends ToolName<UI>> = {
  /** Reads a tool's output. Return `undefined` to leave it unchanged. */
  results: (
    output: NonNullable<ToolRendererProps<UI, Name>["call"]["output"]>["value"],
  ) => readonly FileSearchMatch[] | undefined;
};

/** Shows file search results grouped by path, with literal line numbers and snippets. */
export function fileSearchTool<UI extends UIMessage, Name extends ToolName<UI>, Node>({
  results,
  ...rest
}: FileSearchToolMap<UI, Name> & Shared<UI, Name>): ToolRenderer<UI, Name, Node> {
  return { ...rest, fileSearch: { results } };
}

/**
 * Shows a tool as a Terminal: its command as the title, then what it printed and its exit code. While the call waits
 * for approval, Terminal asks "Run `cmd`?".
 */
export function terminalTool<UI extends UIMessage, Name extends ToolName<UI>, Node>({
  command,
  output,
  exitCode,
  resizable,
  ...rest
}: TerminalToolMap<UI, Name> & Shared<UI, Name>): ToolRenderer<UI, Name, Node> {
  const terminal: TerminalToolMap<UI, Name> = { command };
  if (output) terminal.output = output;
  if (exitCode) terminal.exitCode = exitCode;
  if (resizable) terminal.resizable = true;
  return { ...rest, terminal };
}

/** Shows a tool's file as a Diff inside Tool, which keeps its title, status and approval. */
export function diffTool<UI extends UIMessage, Name extends ToolName<UI>, Node>({
  path,
  files,
  patch,
  before,
  after,
  ...rest
}: DiffToolMap<UI, Name> & Shared<UI, Name>): ToolRenderer<UI, Name, Node> {
  const diff: DiffToolMap<UI, Name> = {};
  if (path) diff.path = path;
  if (files) diff.files = files;
  if (patch) diff.patch = patch;
  if (before) diff.before = before;
  if (after) diff.after = after;
  return { ...rest, diff };
}

/** Shows a tool as a Plan of its steps, like a coding agent's todo list. */
export function planTool<UI extends UIMessage, Name extends ToolName<UI>, Node>({
  items,
  label,
  ...rest
}: PlanToolMap<UI, Name> & Shared<UI, Name>): ToolRenderer<UI, Name, Node> {
  const plan: PlanToolMap<UI, Name> = { items };
  if (label) plan.label = label;
  return { ...rest, plan };
}

/** Shows a tool as a Subagent: what it was asked, then its own steps from a `UIMessage` output, or its answer. */
export function subagentTool<UI extends UIMessage, Name extends ToolName<UI>, Node>({
  label,
  agentName,
  result,
  ...rest
}: SubagentToolMap<UI, Name> & Shared<UI, Name>): ToolRenderer<UI, Name, Node> {
  const subagent: SubagentToolMap<UI, Name> = {};
  if (label) subagent.label = label;
  if (agentName) subagent.agentName = agentName;
  if (result) subagent.result = result;
  return { ...rest, subagent };
}

/**
 * Shows a client tool, one without `execute`, as a Question. Submit and Skip answer it through `addToolOutput`, and
 * the recorded answers show once it has output.
 */
export function questionTool<UI extends UIMessage, Name extends ToolName<UI>, Node>({
  questions,
  answer,
  skip,
  answers,
  ...rest
}: QuestionToolMap<UI, Name> & Shared<UI, Name>): ToolRenderer<UI, Name, Node> {
  const question: QuestionToolMap<UI, Name> = { questions, answer, answers };
  if (skip) question.skip = skip;
  return { ...rest, question };
}

/** Shows a tool as one line, titled by its `heading`, that opens to `detail` when there is one. */
export function rowTool<UI extends UIMessage, Name extends ToolName<UI>, Node>({
  detail,
  ...rest
}: RowToolMap<UI, Name> & Shared<UI, Name>): ToolRenderer<UI, Name, Node> {
  const row: RowToolMap<UI, Name> = {};
  if (detail) row.detail = detail;
  return { ...rest, row };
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

type ToolStep = {
  status: StepStatus;
  call: ToolCallOf<UIMessage>;
  parts?: ChatViewPart[] | undefined;
  replaced?: boolean | undefined;
};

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
): {
  command: string;
  output: string;
  exitCode: number | undefined;
  status: StepStatus;
  resizable?: boolean | undefined;
  outputHeight?: number | undefined;
  onOutputHeightChange?: ((height: number) => void) | undefined;
} {
  const output = call.output?.value;
  // Preliminary output is still streaming, so its exit code isn't final.
  const exitCode = call.output?.state === "available" ? map.exitCode?.(output as never) : undefined;
  const { approval } = call;
  // A command the person denied, or that expired, never ran: a harness reports it as a failed call, but it reads
  // "Denied", as Terminal shows a declined approval.
  const declined =
    approval?.state === "expired" ||
    approval?.state === "cancelled" ||
    approval?.decision?.approved === false;
  return {
    command: map.command((call.input.value ?? {}) as never) ?? "",
    output:
      (output !== undefined ? map.output?.(output as never) : declined ? undefined : error?.message) ?? "",
    exitCode,
    status:
      exitCode !== undefined ? (exitCode === 0 ? "complete" : "error") : declined ? "cancelled" : status,
    ...(map.resizable && {
      resizable: true,
      outputHeight: terminalHeights.get(call.toolCallId),
      onOutputHeightChange: heightKeeper(call.toolCallId),
    }),
  };
}

/** Diff's `files` for a call: one file, or `files`, streaming while its input does. Empty until there's a path. */
export function diffFiles(map: DiffToolMap, { call }: ToolStep): DiffFile[] {
  const input = (call.input.value ?? {}) as never;
  const streaming = call.input.state === "streaming";
  if (map.files) return (map.files(input) ?? []).map((file) => ({ ...file, streaming }));
  const path = map.path?.(input);
  if (!path) return [];
  const file: DiffFile = { path, streaming };
  const patch = map.patch?.(input);
  const before = map.before?.(input);
  const after = map.after?.(input);
  if (patch !== undefined) file.patch = patch;
  if (before !== undefined) file.before = before;
  if (after !== undefined) file.after = after;
  return [file];
}

/** The renderers a conversation takes: `tools` by name, and `dynamic` for dynamic tools. */
export interface ToolRendererSets<Node = unknown> {
  tools?: ToolRenderers<UIMessage, Node> | undefined;
  dynamic?: DynamicToolRenderers<Node> | undefined;
}

/** The renderer for a call: by its name, then by the agent's native name for it, in `tools` and then `dynamic`. */
export function rendererFor<Node>(
  { tools, dynamic }: ToolRendererSets<Node>,
  call: { name: string; nativeName?: string; dynamic: boolean },
): ToolRenderer<UIMessage, string, Node> | undefined {
  for (const name of [call.name, call.nativeName]) {
    if (!name) continue;
    // In the order the chat view reads headings, so a call's title and body come from one renderer.
    for (const set of [tools, dynamic]) {
      const renderer = set && Object.hasOwn(set, name) ? set[name] : undefined;
      if (renderer) return renderer as ToolRenderer<UIMessage, string, Node>;
    }
  }
  return undefined;
}

/**
 * The tool steps among `parts` whose renderer has an `artifact`, in order, with their renderer: each layer shows
 * `renderer.artifact(toolRendererProps(step, actions))` at the end of the message.
 */
export function artifactsOf<Node>(
  parts: readonly { type: string; step?: unknown }[],
  renderers: ToolRendererSets<Node>,
): { step: ToolStep; renderer: ToolRenderer<UIMessage, string, Node> }[] {
  return parts.flatMap((part) => {
    const step = part.type === "step" ? (part.step as ToolStep & { kind?: string }) : undefined;
    if (!step || step.kind !== "tool") return [];
    const renderer = rendererFor(renderers, step.call);
    return renderer?.artifact ? [{ step, renderer }] : [];
  });
}

/** The props of a Question a call shows as. */
export interface QuestionDisplay {
  /** The questions, as Question takes them. */
  questions: Question[];
  /** The recorded answers, once the call has output. */
  submitted?: Answers;
  /** Answers the call, while it waits for them. */
  onSubmit?: (answers: Answers) => Promise<void>;
  /** Skips the call, while it waits, when the preset has `skip`. */
  onSkip?: () => Promise<void>;
}

/** What a layer draws for a call: which component, and its props. Every layer switches on `kind`. */
export type ToolDisplay =
  | { kind: "render" }
  | { kind: "terminal"; terminal: ReturnType<typeof terminalProps> }
  | {
      kind: "plan";
      /** Plan's `items`, and its `label`, which defaults to "Plan". */
      plan: { items: PlanItem[]; label: string | undefined };
    }
  | {
      kind: "subagent";
      /** Subagent's props: its title, its name, the call's status, and its answer as Markdown. */
      subagent: {
        label: string | undefined;
        agentName: string | undefined;
        status: StepStatus;
        result: string | undefined;
      };
      /** A `UIMessage` output's parts, mapped as the view maps a message's, to show inside the Subagent. */
      parts: ChatViewPart[];
    }
  | { kind: "question"; question: QuestionDisplay }
  | {
      kind: "row";
      /** Markdown the row opens to; without it, the row doesn't open. */
      detail: string | undefined;
    }
  | {
      kind: "tool";
      /** Diff's files in place of Tool's input, from a `diff` preset. */
      files: DiffFile[] | undefined;
      /** A display-only call with formatted file-search output. */
      call?: ToolCall;
      /** The renderer has an `output`, which replaces Tool's output once there is one. */
      output: boolean;
    };

const isMessage = (value: unknown): value is UIMessage =>
  typeof value === "object" && value !== null && Array.isArray((value as { parts?: unknown }).parts);

// A whole input that a preset can't read shows as a Tool; one still streaming shows the preset's empty start.
const orFallback = <Value>(value: Value | undefined, streaming: boolean, start: Value) =>
  value ?? (streaming ? start : undefined);

/**
 * What a layer draws for a call with `renderer`: a preset's component, or Tool with a Diff or a custom output. A
 * preset whose readers can't make sense of a whole input falls back to a plain Tool, so a field an agent renamed
 * degrades rather than breaks.
 */
export function toolDisplay(
  renderer: ToolRenderer<UIMessage, string, unknown> | undefined,
  step: ToolStep & { error?: { message: string } | undefined },
  actions: ChatActions,
): ToolDisplay {
  const plain: ToolDisplay = { kind: "tool", files: undefined, output: false };
  if (!renderer) return plain;
  if (renderer.render) return { kind: "render" };
  const { call, status } = step;
  const input = (call.input.value ?? {}) as never;
  const value: unknown = call.output?.value;
  const output = value as never;
  const streaming = call.input.state === "streaming";
  if (renderer.terminal) {
    const command = renderer.terminal.command(input);
    if (command !== undefined || streaming)
      return { kind: "terminal", terminal: terminalProps(renderer.terminal, step, step.error) };
    return plain;
  }
  // Plan, Subagent and a row can't ask, and none of the presets shows an error; Tool shows both.
  const asking = call.approval !== undefined && call.approval.state !== "auto";
  if (asking && (renderer.plan || renderer.subagent || renderer.row)) return plain;
  const failed = call.outcome !== undefined && call.output === undefined;
  if (failed && (renderer.plan || renderer.subagent || renderer.row || renderer.question)) return plain;
  if (renderer.plan) {
    // An earlier version of a plan the agent rewrote is one line; only the newest shows its steps.
    if (step.replaced) return { kind: "row", detail: undefined };
    const items = orFallback(renderer.plan.items(input), streaming, []);
    if (!items) return plain;
    // Plan's status follows its items, so it opens while one runs.
    return { kind: "plan", plan: { items, label: renderer.plan.label?.(input) } };
  }
  if (renderer.subagent) {
    const { label, agentName, result } = renderer.subagent;
    const nested = isMessage(value) ? value : undefined;
    // The chat view maps a `UIMessage` output's parts with the chat's titles; a step from elsewhere maps them bare.
    const parts =
      step.parts ??
      (nested?.parts ?? []).flatMap(
        (part, index) =>
          (fromUIMessagePart(part, { messageId: call.toolCallId, index }) ?? []) as ChatViewPart[],
      );
    return {
      kind: "subagent",
      subagent: {
        label: label?.(input),
        agentName: agentName?.(input),
        status,
        result: output !== undefined && !nested ? result?.(output) : undefined,
      },
      parts,
    };
  }
  if (renderer.question) {
    const map = renderer.question;
    const questions = orFallback(map.questions(input), streaming, []);
    if (!questions) return plain;
    const question: QuestionDisplay = { questions };
    const submitted = call.output !== undefined ? map.answers(output, input) : undefined;
    if (submitted) question.submitted = submitted;
    if (!streaming && call.output === undefined && call.outcome === undefined) {
      question.onSubmit = (answers) => actions.answer(call.toolCallId, map.answer(answers, input));
      const { skip } = map;
      if (skip) question.onSkip = () => actions.answer(call.toolCallId, skip(input));
    }
    return { kind: "question", question };
  }
  if (renderer.row) {
    return { kind: "row", detail: output !== undefined ? renderer.row.detail?.(output) : undefined };
  }
  if (renderer.fileSearch && !renderer.output && call.output !== undefined) {
    const matches = renderer.fileSearch.results(output);
    if (matches) {
      return { ...plain, call: { ...call, output: { ...call.output, value: fileSearchMarkdown(matches) } } };
    }
  }
  const files = renderer.diff ? diffFiles(renderer.diff, step) : undefined;
  if (files && files.length === 0 && !streaming)
    return { kind: "tool", files: undefined, output: !!renderer.output };
  return { kind: "tool", files, output: !!renderer.output };
}
