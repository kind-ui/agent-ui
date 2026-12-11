import type { SuggestionItem } from "../../types/index.js";

/** A prompt offered while the chat is empty: its words, and what it sends when they differ. */
export interface ChatStarter {
  /** Defaults to the `label`. */
  id?: string;
  label: string;
  /** A second line under the label. */
  description?: string;
  /** What a press sends. Defaults to the `label`. */
  prompt?: string;
}

/** Prompts offered while the chat is empty, each a string or a `ChatStarter`. */
export type ChatStarters = readonly (string | ChatStarter)[];

const entry = (starter: string | ChatStarter): ChatStarter =>
  typeof starter === "string" ? { label: starter } : starter;

const items = new WeakMap<ChatStarters, SuggestionItem[]>();

/** The starters as Suggestion's items, one array per `starters`. */
export function starterItems(starters: ChatStarters): SuggestionItem[] {
  let found = items.get(starters);
  if (!found) {
    found = starters.map((starter) => {
      const { id, label, description } = entry(starter);
      return description ? { id: id ?? label, label, description } : { id: id ?? label, label };
    });
    items.set(starters, found);
  }
  return found;
}

/** What the starter with `id` sends, `undefined` for an id it doesn't have. */
export function starterPrompt(starters: ChatStarters, id: string): string | undefined {
  const found = starters.map(entry).find((starter) => (starter.id ?? starter.label) === id);
  return found && (found.prompt ?? found.label);
}

/** The empty state's title unless one is given: `false` or `""` shows none. */
export const EMPTY_TITLE = "How can I help?";
