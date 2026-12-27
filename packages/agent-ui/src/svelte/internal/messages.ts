import { type Messages, mergeMessages } from "@kind-ui/agent-ui/core";
import { type Component, getContext, setContext } from "svelte";

const MESSAGES = Symbol("kind-messages");

type Read = () => Messages | undefined;

/**
 * Reads the messages the nearest `setMessages` gives, merged with the ones around it. Call it while a component
 * starts, and call what it returns in `$derived` or the template, so a change reaches you.
 */
export const getMessages = (): Read => getContext<Read | undefined>(MESSAGES) ?? (() => undefined);

/**
 * Gives every Agent UI component inside this one its messages: their language and replacement words. Call it while
 * a component starts, with a function that reads them, so a change reaches every component. Messages set inside
 * others override them.
 */
export function setMessages(messages: () => Messages | undefined): void {
  const outer = getContext<Read | undefined>(MESSAGES);
  setContext<Read>(MESSAGES, () => mergeMessages(outer?.(), messages()));
}

/** Parts whose root takes its `messages` from the nearest `setMessages` unless it's passed them. */
export function withMessages<Parts extends { Root: Component<never> }>(parts: Parts): Parts {
  const inner = parts.Root as unknown as (internals: unknown, props: object) => unknown;
  const Root = (internals: unknown, props: Record<PropertyKey, unknown>) => {
    const read = getContext<Read | undefined>(MESSAGES);
    const messages = () => (props.messages as Messages | undefined) ?? read?.();
    return inner(
      internals,
      new Proxy(props, {
        get: (target, key) => (key === "messages" ? messages() : Reflect.get(target, key)),
        has: (target, key) => key === "messages" || Reflect.has(target, key),
        ownKeys: (target) => {
          const keys = Reflect.ownKeys(target);
          return keys.includes("messages") ? keys : [...keys, "messages"];
        },
        getOwnPropertyDescriptor: (target, key) =>
          key === "messages"
            ? { enumerable: true, configurable: true, value: messages() }
            : Reflect.getOwnPropertyDescriptor(target, key),
      }),
    );
  };
  return { ...parts, Root: Root as unknown as Parts["Root"] };
}
