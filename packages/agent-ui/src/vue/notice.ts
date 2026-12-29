import { noticePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, h, type Slot, type SlotsType, type VNode } from "vue";
import { useMessages, withMessages, withProvided } from "./internal/messages.js";

// The root's props and `#render` slot, with plain `default` and `#actions` slots for the notice's content.
type WithActions<C extends abstract new (...args: never) => { $slots: { render?: unknown } }> = new (
  ...args: never
) => Omit<InstanceType<C>, "$slots"> & {
  $slots: {
    default?: () => VNode[];
    actions?: () => VNode[];
    heading?: () => VNode[];
    icon?: () => VNode[];
    render?: InstanceType<C>["$slots"]["render"];
  };
};

const parts = createParts(noticePrimitive, {
  root: "div",
  icon: "span",
  title: "p",
  description: "div",
  reset: "p",
  actions: "div",
  copy: "button",
  dismiss: "button",
});

/** The bare root, for arranging the parts yourself. */
export const NoticeRoot = withMessages(parts.Root, "NoticeRoot");

/** The variant's status mark, or the root's `icon`, unless you fill the default slot. */
export const NoticeIcon = defineComponent({
  name: "NoticeIcon",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Icon, attrs, {
        ...slots,
        default:
          slots.default ?? (({ state }: { state: { icon: unknown } }) => state.icon as VNode | undefined),
      });
  },
}) as unknown as typeof parts.Icon;
export const NoticeDescription = parts.Description;
export const NoticeActions = parts.Actions;
export const NoticeCopy = parts.Copy;
export const NoticeDismiss = parts.Dismiss;

/** The root's `heading`, else its `label`, unless you fill the default slot. Rendered only with one of them. */
export const NoticeTitle = defineComponent({
  name: "NoticeTitle",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Title, attrs, {
        ...slots,
        default:
          slots.default ??
          (({ state }: { state: { label: string; heading: unknown } }) =>
            (state.heading as VNode | string | undefined) ?? state.label),
      });
  },
}) as unknown as typeof parts.Title;

/** When the limit resets, like "Resets Tuesday at 9:00 AM.", unless you fill the default slot. Rendered only with `resets-at`. */
export const NoticeReset = defineComponent({
  name: "NoticeReset",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Reset, attrs, {
        ...slots,
        default: slots.default ?? (({ state }: { state: { text: string } }) => state.text),
      });
  },
}) as unknown as typeof parts.Reset;

/**
 * A calm callout: its mark, its `label` as the title, the reset line with `resets-at`, the default slot as its text,
 * then the `#actions` slot and Dismiss while `on-dismiss` is set and it's `dismissible`. A `#heading` slot replaces the
 * title's text and an `#icon` slot the status mark (or pass `heading` and `icon` as props). To arrange the parts
 * yourself, use `NoticeRoot`.
 */
export const Notice = defineComponent({
  name: "Notice",
  inheritAttrs: false,
  slots: Object as SlotsType<{
    default?: () => VNode[];
    actions?: () => VNode[];
    heading?: () => VNode[];
    icon?: () => VNode[];
    render?: Slot;
  }>,
  setup(_, { attrs, slots }) {
    const messages = useMessages();
    return () =>
      h(
        parts.Root,
        // A slot shows the title or swaps the mark only once the root knows it's there.
        {
          ...withProvided(attrs, messages),
          ...(slots.heading ? { heading: true } : {}),
          ...(slots.icon ? { icon: true } : {}),
        },
        {
          render: slots.render,
          default: () => [
            h(NoticeIcon, null, slots.icon ? () => slots.icon?.() : undefined),
            h(NoticeTitle, null, slots.heading ? () => slots.heading?.() : undefined),
            h(NoticeReset),
            h(NoticeDescription, null, () => slots.default?.()),
            h(NoticeActions, null, () => slots.actions?.()),
            h(NoticeCopy, null, { default: ({ state }: { state: { label: string } }) => state.label }),
            h(NoticeDismiss),
          ],
        },
      );
  },
}) as unknown as WithActions<typeof parts.Root>;
