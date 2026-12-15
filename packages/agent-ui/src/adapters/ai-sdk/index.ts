// Spec §4.3.
// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { ChatStatus, UIMessage } from "ai";
import type { Message } from "../../types/index.js";
import { fromUIMessage, splitSteering } from "./chat.js";
import type { ToolTitles } from "./parts.js";

export type { ApprovalDecision, ApprovalResponse } from "./approval.js";
export { toApprovalResponse } from "./approval.js";
export { turnChanges } from "./changes.js";
export type {
  ChatActions,
  ChatDecision,
  ChatDraft,
  ChatLike,
  ChatSendOptions,
  ChatSteer,
  ChatView,
  ChatViewOptions,
  ChatViewState,
  ComposerSends,
  DynamicToolViews,
  ToolView,
  ToolViews,
} from "./chat.js";
export {
  composerSends,
  createChatView,
  liveActions,
  messageText,
  summarizeTurn,
  waitsOnPerson,
} from "./chat.js";
export type { PartContext, ToolTitleInput, ToolTitles } from "./parts.js";
export { fromUIMessagePart } from "./parts.js";
export type {
  DataRendererProps,
  DataRenderers,
  DiffToolMap,
  DynamicToolRenderers,
  PlanToolMap,
  QuestionDisplay,
  QuestionToolMap,
  RowToolMap,
  SubagentToolMap,
  TerminalToolMap,
  ToolDisplay,
  ToolRenderer,
  ToolRendererSets,
  ToolRenderers,
} from "./renderers.js";
export {
  artifactsOf,
  defineToolRenderers,
  diffFiles,
  diffTool,
  planTool,
  questionTool,
  rendererFor,
  rowTool,
  subagentTool,
  terminalProps,
  terminalTool,
  toolDisplay,
  toolRendererProps,
} from "./renderers.js";
export type {
  ApprovalRule,
  ApprovalRules,
  ApprovalRulesOptions,
  ApprovalScope,
  ApprovalScopeWords,
  PolicyTools,
  ToolApprovalWithRulesOptions,
} from "./rules.js";
export { createApprovalRules, toolApprovalWithRules } from "./rules.js";
export type { ChatSettings, TurnSettings } from "./settings.js";
export { chatSettingsChanges, createTurnSettings } from "./settings.js";
export type { ChatStarter, ChatStarters } from "./starters.js";
export { EMPTY_TITLE, starterItems, starterPrompt } from "./starters.js";
export { fromChatStatus } from "./status.js";
export type { ChatGroup, SummarizeOptions, ToolSummary, TurnSummary } from "./summary.js";
export { chatGroup, streams, workParts } from "./summary.js";
export type {
  ChatViewMessage,
  ChatViewPart,
  ToolCallOf,
  ToolHeadingProps,
  ToolInputOf,
  ToolName,
  ToolOutputOf,
  ToolRendererProps,
  ToolsOf,
} from "./types.js";

/** What the chat says about its in-flight turn: `useChat`'s `status` and `error`. */
export interface UIChatState {
  /** The chat's status, which becomes the last message's. */
  status?: ChatStatus;
  /** The chat's error. Its `message` becomes the last message's `error`. */
  error?: { message: string } | undefined;
}

/** Options for `fromUIMessages`. */
export interface FromUIMessagesOptions {
  /** Titles in words by tool name, which become each call's `title`, so Tool shows "Read `sign-in.ts`", not `read_file`. */
  toolTitles?: ToolTitles;
}

/**
 * Maps AI SDK UI messages to neutral messages. The chat's `status` describes the in-flight turn, so it applies to
 * the last message, as does its `error`; every earlier message is `"complete"`. Takes the `status` alone too. A
 * steered message splits at each `steering-message` part: the parts before keep its id, the steer is a user message
 * `<id>:steer:<steer id>`, and the parts after are `<id>:after:<steer id>`.
 */
export function fromUIMessages(
  messages: readonly UIMessage[],
  chat?: ChatStatus | UIChatState,
  { toolTitles }: FromUIMessagesOptions = {},
): Message[] {
  const { status, error } =
    typeof chat === "object" && chat !== null ? chat : { status: chat, error: undefined };
  const last = messages.length - 1;
  return messages.flatMap((message, index) => {
    const pieces = splitSteering(message);
    return pieces.flatMap((piece, at) => {
      const end = at === pieces.length - 1;
      const mapped = fromUIMessage(piece, index === last && end ? { status, error } : undefined, toolTitles);
      return mapped.parts.length > 0 || (end && mapped.status !== "complete") ? [mapped] : [];
    });
  });
}
