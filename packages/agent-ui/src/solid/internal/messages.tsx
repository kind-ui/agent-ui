import { type Messages, mergeMessages } from "@kind-ui/agent-ui/core";
import type { JSX } from "@solidjs/web";
import { type Component, createContext, merge, useContext } from "solid-js";

const MessagesContext = createContext<() => Messages | undefined>(() => undefined);

/** The messages the nearest `MessagesProvider` gives, merged with the ones around it. */
export const useMessages = (): (() => Messages | undefined) => useContext(MessagesContext);

export type MessagesProviderProps = {
  /** The language and words for every component inside. A provider inside another overrides its messages. */
  messages: Messages;
  children?: JSX.Element;
};

/** Gives every Agent UI component inside its messages: their language and replacement words. */
export function MessagesProvider(props: MessagesProviderProps) {
  const outer = useMessages();
  return (
    <MessagesContext value={() => mergeMessages(outer(), props.messages)}>{props.children}</MessagesContext>
  );
}

/** A root that takes its `messages` from the nearest `MessagesProvider` unless it's passed them. */
export function withMessages<Props extends { messages?: Messages | undefined }>(
  Root: Component<Props>,
): Component<Props> {
  return (props) => {
    const messages = useMessages();
    return Root(
      merge(props, {
        get messages() {
          return props.messages ?? messages();
        },
      }) as Props,
    );
  };
}
