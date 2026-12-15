// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { UIMessage } from "ai";
import { type ChatLike, waitsOnPerson } from "./chat.js";

/**
 * What the person chose for the agent, like its model, effort and approval mode, kept per turn: a turn's requests all
 * send the settings it started with, and a change made while it runs applies from the next message.
 */
export interface TurnSettings<Settings> {
  /** What the person chose last. */
  get(): Settings;
  /** Takes the person's choice, which the next message sends. A running turn keeps its own. */
  set(settings: Settings): void;
  /**
   * The settings a request sends. A continuation, whose last message is the answer it continues after an approval or
   * a tool's output, sends its turn's own; a new message sends the person's choice, which its turn then keeps. Call it
   * from the transport's `prepareSendMessagesRequest`, which has the chat's id and messages.
   */
  forRequest(chatId: string, messages: readonly UIMessage[]): Settings;
  /**
   * Whether the chat's turn, running or waiting on the person, runs with settings other than the person's choice, so
   * a note can say the change applies to the next message.
   */
  pending(chat: Pick<ChatLike, "id" | "status" | "messages">): boolean;
  /** Calls `listener` when the person's choice changes. Returns a function that stops it. */
  subscribe(listener: () => void): () => void;
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * Keeps the person's settings for the agent per turn. A harness, like `HarnessAgent` with fx, refuses to continue a
 * turn, after an approval, with settings other than the ones it started with; with these, a change the person makes
 * mid-turn reaches the next message instead of ending the running one.
 */
export function createTurnSettings<Settings>(initial: Settings): TurnSettings<Settings> {
  let chosen = initial;
  const turns = new Map<string, Settings>();
  const listeners = new Set<() => void>();
  return {
    get: () => chosen,
    set(settings) {
      if (same(settings, chosen)) return;
      chosen = settings;
      for (const listener of listeners) listener();
    },
    forRequest(chatId, messages) {
      const pinned = turns.get(chatId);
      if (pinned !== undefined && messages.at(-1)?.role === "assistant") return pinned;
      turns.set(chatId, chosen);
      return chosen;
    },
    pending(chat) {
      const pinned = turns.get(chat.id);
      const busy = chat.status === "submitted" || chat.status === "streaming" || waitsOnPerson(chat);
      return busy && pinned !== undefined && !same(pinned, chosen);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** What the chat composer's Model Control and Approval Mode choose: start `createTurnSettings` with what they show. */
export interface ChatSettings {
  /** The chosen model's `id`. */
  model?: string;
  /** The chosen model's effort level. */
  effort?: string;
  /** The chosen model's context window. */
  contextWindow?: string;
  /** The chosen approval mode's `value`. */
  mode?: string;
}

/** Model Control's and Approval Mode's change handlers, each writing its choice into `settings` and keeping the rest. */
export function chatSettingsChanges(settings: TurnSettings<ChatSettings>) {
  const change = (key: keyof ChatSettings) => (value: string) =>
    settings.set({ ...settings.get(), [key]: value });
  return {
    onModelChange: change("model"),
    onEffortChange: change("effort"),
    onContextWindowChange: change("contextWindow"),
    onModeChange: change("mode"),
  };
}
