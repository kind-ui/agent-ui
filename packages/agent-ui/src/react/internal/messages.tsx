"use client";

import { type Messages, mergeMessages } from "@kind-ui/agent-ui/core";
import {
  createContext,
  createElement,
  type FunctionComponent,
  type ReactNode,
  useContext,
  useMemo,
} from "react";

const MessagesContext = createContext<Messages | undefined>(undefined);

/** The messages the nearest `MessagesProvider` gives, merged with the ones around it. */
export const useMessages = (): Messages | undefined => useContext(MessagesContext);

export type MessagesProviderProps = {
  /** The language and words for every component inside. A provider inside another overrides its messages. */
  messages: Messages;
  children?: ReactNode;
};

/** Gives every Agent UI component inside its messages: their language and replacement words. */
export function MessagesProvider({ messages, children }: MessagesProviderProps) {
  const outer = useContext(MessagesContext);
  const merged = useMemo(() => mergeMessages(outer, messages), [outer, messages]);
  return createElement(MessagesContext.Provider, { value: merged }, children);
}

/** A root that takes its `messages` from the nearest `MessagesProvider` unless it's passed them. */
export function withMessages<Props extends { messages?: Messages | undefined }>(
  Root: (props: Props) => ReactNode,
): FunctionComponent<Props> {
  return function MessagesRoot(props: Props) {
    const messages = useContext(MessagesContext);
    return createElement(Root as FunctionComponent<Props>, {
      ...props,
      messages: props.messages ?? messages,
    });
  };
}
