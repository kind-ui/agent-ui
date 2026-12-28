import {
  conversationPrimitive,
  type FollowController,
  followJumpPrimitive,
  followMinimapPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, type FunctionalComponent, h, type Slots, type VNodeChild } from "vue";
import { withMessages } from "./internal/messages.js";

// Vue emits callbacks even without a listener. Keep range measurement opt-in.
const primitive = Object.defineProperty(
  Object.assign((options: never) => conversationPrimitive(options), conversationPrimitive, {
    options: { ...conversationPrimitive.options, onVisibleRangeChange: "action" },
  }),
  "name",
  { value: conversationPrimitive.name },
) as typeof conversationPrimitive;

const conversation = createParts(primitive, {
  root: "div",
  viewport: "div",
  content: "div",
  row: "div",
  jump: "button",
  empty: "div",
  "empty-title": "div",
  "empty-description": "div",
  skeleton: "div",
  loading: "div",
  error: "div",
  "error-icon": "span",
  "error-text": "div",
  retry: "button",
  marks: "div",
  mark: "span",
  "turn-rail": "div",
  minimap: "div",
  "turn-mark": "button",
  earlier: "div",
  "new-since": "div",
});

/** Pass `:controller="createConversationController()"` (from `@kind-ui/agent-ui/core`) to scroll it from outside. */
export const Conversation = withMessages(conversation.Root, "Conversation");
export const ConversationViewport = conversation.Viewport;
/**
 * With `virtualize`, render rows from its state, keyed by index so each measurement stays with its row:
 * `<ConversationContent v-slot="{ state }"><ConversationRow v-for="row in state.rows" :key="row.index" :value="row.key" :index="row.index">…`.
 */
export const ConversationContent = conversation.Content;
export const ConversationRow = conversation.Row;
const FollowJump = createParts(followJumpPrimitive, { root: "button" }).Root;
export const FollowMinimap = createParts(followMinimapPrimitive, { root: "div" }).Root;

/** Render without children. Pass a controller to use the button outside a Conversation. */
export const ConversationJump: FunctionalComponent<
  InstanceType<typeof conversation.Jump>["$props"] & { controller?: FollowController },
  Record<never, never>,
  InstanceType<typeof conversation.Jump>["$slots"]
> = ({ controller, ...attrs }, { slots }) =>
  controller
    ? h(
        FollowJump,
        { ...attrs, followController: controller },
        {
          ...slots,
          default: ({ state }: { state: { label: string } }) => state.label,
        },
      )
    : h(conversation.Jump, attrs, slots);
ConversationJump.inheritAttrs = false;
export const ConversationEmpty = conversation.Empty;
export const ConversationEmptyTitle = conversation.EmptyTitle;
export const ConversationEmptyDescription = conversation.EmptyDescription;
/** The error's status mark. Hidden from assistive technology: the words say it. */
export const ConversationErrorIcon = conversation.ErrorIcon;
/**
 * One mark on the track, at `--kind-conversation-mark` (0 to 1) down it. `value` is its step. A Vue component renders
 * again only when its props change, so a host render that keeps the marks renders none of them.
 */
export const ConversationMark = conversation.Mark;

/** The minimap `ConversationMarks` draws with `minimap`: the whole conversation to scale and a window where the view is. */
export const ConversationMinimap = conversation.Minimap;

// A part with default children, unless the host passes its own default slot.
const withDefault = <Part extends object>(
  name: string,
  part: Part,
  children: (scope: { state: never }) => VNodeChild,
): Part =>
  defineComponent({
    name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => h(part, attrs, { ...slots, default: slots.default ?? children } as Slots);
    },
  }) as unknown as Part;

/** Three placeholder rows while `status` is `"loading"`, unless you pass children. Hidden from assistive technology. */
export const ConversationSkeleton = withDefault("ConversationSkeleton", conversation.Skeleton, () => [
  h("span"),
  h("span"),
  h("span"),
]);

/** The visually hidden status read while `status` is `"loading"`: "Loading conversation", unless you pass children. */
export const ConversationLoading = withDefault(
  "ConversationLoading",
  conversation.Loading,
  () => "Loading conversation",
);

/** The `error` option's words, unless you pass children. */
export const ConversationErrorText = withDefault(
  "ConversationErrorText",
  conversation.ErrorText,
  ({ state }: { state: { error: string | undefined } }) => state.error,
);

/**
 * At the top while `onLoadEarlier` is set: "Loading earlier messages" while it loads, "Beginning of conversation" once
 * `hasEarlier` is `false`, unless you pass children. Always its own height, so its words changing moves nothing.
 */
export const ConversationEarlier = withDefault(
  "ConversationEarlier",
  conversation.Earlier,
  ({ state }: { state: { label: string } }) => state.label,
);

/** "New since your last visit", unless you pass children. Shown only in the row of the message at `newSince`. */
export const ConversationNewSince = withDefault(
  "ConversationNewSince",
  conversation.NewSince,
  () => "New since your last visit",
);

/** Calls `onRetry`, shown only while it's set. "Retry", unless you pass children. */
export const ConversationRetry = withDefault("ConversationRetry", conversation.Retry, () => "Retry");

/** Shown while `status` is `"error"`: its mark, its words and Retry, unless you pass children. */
export const ConversationError = withDefault("ConversationError", conversation.Error, () => [
  h(ConversationErrorIcon),
  h(ConversationErrorText),
  h(ConversationRetry),
]);

/**
 * The track beside the scrollbar that shows each message in `marks`, one `ConversationMark` per 4px step that holds
 * one, unless you pass children. Also renders the keyboard-operable shortcuts from `turnMarks`, and with `minimap`
 * the whole conversation to scale, `ConversationMinimap`.
 */
export const ConversationMarks = withDefault(
  "ConversationMarks",
  conversation.Marks,
  ({ state }: { state: { marks: readonly number[]; turns: readonly number[] } }) => [
    h(conversation.Minimap),
    ...state.marks.map((step) => h(ConversationMark, { key: step, value: String(step) })),
    state.turns.length > 0
      ? h(conversation.TurnRail, null, () =>
          state.turns.map((index, i) =>
            h(conversation.TurnMark, { key: index, value: String(index), ordinal: i + 1 }),
          ),
        )
      : null,
  ],
);
