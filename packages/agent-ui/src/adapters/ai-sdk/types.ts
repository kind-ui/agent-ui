// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { DeepPartial, UIDataTypes, UIMessage, UITools } from "ai";
import type { Approval, Message, Part, Step, StepBase, StepStatus, ToolCall } from "../../types/index.js";
import type { TurnSummary } from "./summary.js";

/** The tools a chat's message type declares, by name: `UIMessage`'s third type argument. */
export type ToolsOf<UI extends UIMessage> =
  UI extends UIMessage<unknown, UIDataTypes, infer Tools extends UITools> ? Tools : UITools;

/** A name of one of the chat's tools. */
export type ToolName<UI extends UIMessage> = keyof ToolsOf<UI> & string;

/** The tool `Name`'s input as a renderer reads it: partial, since it may still be streaming. */
export type ToolInputOf<UI extends UIMessage, Name extends ToolName<UI>> = DeepPartial<
  ToolsOf<UI>[Name]["input"]
>;
/** The tool `Name`'s output. */
export type ToolOutputOf<UI extends UIMessage, Name extends ToolName<UI>> = ToolsOf<UI>[Name]["output"];
type InputOf<UI extends UIMessage, Name extends ToolName<UI>> = ToolInputOf<UI, Name>;
type OutputOf<UI extends UIMessage, Name extends ToolName<UI>> = ToolOutputOf<UI, Name>;

/** A call to the tool `Name`, typed from the chat's tools. Its input is partial while `input.state` is `"streaming"`. */
export type ToolCallOf<UI extends UIMessage, Name extends ToolName<UI> = ToolName<UI>> = {
  [N in Name]: Omit<ToolCall<unknown, OutputOf<UI, N>>, "input"> & {
    name: N;
    input:
      | { state: "streaming"; value: InputOf<UI, N> | undefined }
      | { state: "ready"; value: ToolsOf<UI>[N]["input"] };
  };
}[Name];

/** What a tool's `heading` reads to word a call. */
export interface ToolHeadingProps<UI extends UIMessage, Name extends ToolName<UI>> {
  input: InputOf<UI, Name>;
  /** The call's output, once it has one. */
  output?: OutputOf<UI, Name> | undefined;
  status: StepStatus;
}

/** What a renderer for the tool `Name` gets. */
export interface ToolRendererProps<UI extends UIMessage, Name extends ToolName<UI>> {
  /** The whole call, as Tool takes it. */
  call: ToolCallOf<UI, Name>;
  /** The call's input so far: partial while it streams, `{}` before its first chunk. */
  input: InputOf<UI, Name>;
  /** `undefined` until the tool has output. */
  output: OutputOf<UI, Name> | undefined;
  /** The call's step status, like `"running"` or `"awaiting-input"` while it waits for a person. */
  status: StepStatus;
  /** The call's approval request, while it has one. */
  approval: Approval | undefined;
  /** Approves the call while its request is open. Settles once the chat has the answer, not when the tool has run. */
  approve(): Promise<void>;
  /** Denies the call while its request is open, with an optional reason. Settles once the chat has the answer. */
  deny(reason?: string): Promise<void>;
  /** Gives a client tool, one without `execute`, its output through the chat's `addToolOutput`. */
  answer(output: OutputOf<UI, Name>): Promise<void>;
  /** Fails a client tool with `errorText`, like a person declining it. */
  answerError(errorText: string): Promise<void>;
}

/** A message whose tool calls are typed from the chat's tools. It's a `Message` wherever one is taken. */
export interface ChatViewMessage<UI extends UIMessage = UIMessage> extends Omit<Message, "parts"> {
  parts: ChatViewPart<UI>[];
  /** A steer the run hasn't read yet, `"steering"`, or didn't take, `"not-sent"`: Message's `delivery`. */
  delivery?: "steering" | "not-sent";
  /** An assistant turn in numbers, from `summarizeTurn`: kept as one object while a chunk doesn't change it. */
  summary?: TurnSummary;
  /**
   * Where it sits among its versions, with `branches`, while it has others: Message's `branchIndex` and
   * `branchCount`. `disabled` while the chat runs, when switching is refused. Key its row by `key`, the same for
   * every version, so switching keeps the row and its focus.
   */
  branch?: { index: number; count: number; disabled: boolean; key: string };
  /**
   * With `branches`, Edit (a person's message) or Regenerate (an answer) reach it: not a steer, nor an earlier piece
   * of a steered answer.
   */
  revisable?: boolean;
}

/** A part of a `ChatViewMessage`: a `Part` whose tool steps carry `ToolCallOf<UI>`. */
export type ChatViewPart<UI extends UIMessage = UIMessage> =
  | Exclude<Part, { type: "step" }>
  | {
      type: "step";
      id: string;
      step:
        | Exclude<Step, { kind: "tool" }>
        | (StepBase & {
            kind: "tool";
            call: ToolCallOf<UI>;
            /** Where Always allow reaches, like "in this chat", for a tool that offers it: Tool's `alwaysScope`. */
            alwaysScope?: string;
            /** The parts of a `UIMessage` output, like a subagent's progress, mapped as the chat's are. */
            parts?: ChatViewPart<UI>[];
            /** The message calls the same tool again later, like a todo list rewritten as the agent works. */
            replaced?: boolean;
          });
    };
