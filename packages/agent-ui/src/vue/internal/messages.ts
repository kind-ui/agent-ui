import { type Messages, mergeMessages } from "@kind-ui/agent-ui/core";
import {
  computed,
  defineComponent,
  h,
  type InjectionKey,
  inject,
  type PropType,
  provide,
  type Ref,
} from "vue";

const MESSAGES: InjectionKey<Ref<Messages | undefined>> = Symbol("kind-messages");

/** The messages the nearest `MessagesProvider` gives, merged with the ones around it. */
export const useMessages = (): Ref<Messages | undefined> | undefined => inject(MESSAGES, undefined);

/** Gives every Agent UI component inside its messages: their language and replacement words. */
export const MessagesProvider = defineComponent({
  name: "MessagesProvider",
  props: {
    /** The language and words for every component inside. A provider inside another overrides its messages. */
    messages: { type: Object as PropType<Messages>, required: true },
  },
  setup(props, { slots }) {
    const outer = useMessages();
    provide(
      MESSAGES,
      computed(() => mergeMessages(outer?.value, props.messages)),
    );
    return () => slots.default?.();
  },
});

/** `attrs` with the provided messages filled in unless they hold their own. */
export const withProvided = <Attrs extends Record<string, unknown>>(
  attrs: Attrs,
  messages: Ref<Messages | undefined> | undefined,
): Attrs => (attrs.messages == null && messages?.value ? { ...attrs, messages: messages.value } : attrs);

/**
 * A root that takes its `messages` from the nearest `MessagesProvider` unless it's passed them. A composed component
 * calls `useMessages` and `withProvided` in its own setup instead, so a stream doesn't update one more component.
 */
export function withMessages<Root>(Root: Root, name: string): Root {
  return defineComponent({
    name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      const messages = useMessages();
      return () => h(Root as Parameters<typeof h>[0], withProvided(attrs, messages), slots);
    },
  }) as unknown as Root;
}
