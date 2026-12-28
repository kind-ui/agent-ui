import type { Label, LabelDefinition } from "../messages.js";

export type ConversationMessages = {
  loadingEarlier: Label;
  beginningOfConversation: Label;
};

export const CONVERSATION_MESSAGES: LabelDefinition<ConversationMessages> = {
  name: "conversation",
  defaults: {
    loadingEarlier: "Loading earlier messages",
    beginningOfConversation: "Beginning of conversation",
  },
};
