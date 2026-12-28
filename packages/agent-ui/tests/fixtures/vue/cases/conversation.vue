<script lang="ts">
import { type ConversationStatus, createConversationController } from "@kind-ui/agent-ui/core";
import { defineComponent, h, onMounted, onUnmounted, type PropType, shallowRef } from "vue";
import {
  Conversation,
  ConversationContent,
  ConversationEarlier,
  ConversationEmpty,
  ConversationEmptyDescription,
  ConversationEmptyTitle,
  ConversationError,
  ConversationJump,
  ConversationLoading,
  ConversationMarks,
  ConversationRow,
  ConversationSkeleton,
  ConversationViewport,
  FollowMinimap,
} from "../../../../src/vue/conversation.js";
import {
  type ConversationRestore,
  type ConversationStates,
  earlierPager,
  fixtureFollow,
  hostTurns,
  conversationLines as lines,
  restorePositions,
  restoreRows,
  retryRecorder,
  turnPreviewFixture,
} from "../../shared/conversation.js";
import { expose } from "../../shared/expose.js";
import { useFlush } from "./flush.js";

export const variants = [
  "host-scroller",
  "chat",
  "empty",
  "chat-10",
  "chat-500",
  "virtual",
  "navigation",
  "turns",
  "turns-virtual",
  "remount",
  "restore",
  "earlier",
  "loading",
  "error",
  "error-plain",
  "welcome",
] as const;

const HostScroller = defineComponent({
  setup() {
    const viewport = shallowRef<HTMLElement | null>(null);
    const follow = fixtureFollow(() => viewport.value);
    let disconnect: (() => void) | undefined;
    onMounted(() => {
      if (viewport.value) disconnect = follow.connect(viewport.value);
    });
    onUnmounted(() => disconnect?.());
    return () => [
      h(
        "div",
        { ref: viewport, "data-host-scroller": "", class: "h-32 overflow-auto" },
        Array.from({ length: 10 }, (_, index) => h("p", { class: "h-6" }, `Message ${index + 1}`)),
      ),
      h(ConversationJump, { controller: follow }),
      h(FollowMinimap, { class: "h-32", followController: follow, turns: hostTurns }),
    ];
  },
});

type Message = { id: string; role: "user" | "assistant"; text: string };

const message = (serial: number, prefix = "m"): Message => ({
  id: `${prefix}${serial}`,
  role: serial % 2 === 0 ? "user" : "assistant",
  text: lines[serial % lines.length] as string,
});
const messages = (from: number, count: number, prefix?: string) =>
  Array.from({ length: count }, (_, i) => message(from + i, prefix));

const bubble = (m: Message) =>
  m.role === "user"
    ? h(
        "p",
        {
          "data-message": m.id,
          class: "ms-auto w-fit max-w-[80%] rounded-2xl bg-[var(--kind-color-hover)] px-3.5 py-2",
        },
        m.text,
      )
    : h("p", { "data-message": m.id }, m.text);

const Row = defineComponent({
  name: "Row",
  props: {
    message: { type: Object as PropType<Message>, required: true },
    index: { type: Number, required: true },
  },
  setup(props) {
    return () =>
      h(ConversationRow, { value: props.message.id, index: props.index }, () => bubble(props.message));
  },
});

const Chat = defineComponent({
  name: "Chat",
  props: {
    count: { type: Number, required: true },
    virtualize: Boolean,
    turns: Boolean,
    navigation: Boolean,
  },
  setup(props) {
    const all = shallowRef(messages(0, props.count));
    const controller = createConversationController();
    let range: import("@kind-ui/agent-ui/core").ConversationVisibleRange | null = null;
    onMounted(() => {
      let appended = props.count;
      let older = 0;
      expose({
        kindConversation: {
          append: (n = 1) => {
            const added = messages(appended, n);
            appended += n;
            all.value = [...all.value, ...added];
          },
          prepend: (n = 1) => {
            const added = messages(older, n, "o");
            older += n;
            controller.prepend();
            all.value = [...added, ...all.value];
          },
          stream: (chunk: string) => {
            const list = all.value;
            all.value = list.map((m, i) => (i === list.length - 1 ? { ...m, text: m.text + chunk } : m));
          },
          remove: (n = 1) => {
            all.value = all.value.slice(0, -n);
          },
          visibleRange: () => range,
        },
      });
    });
    const row = (m: Message, index: number, key: string | number = m.id) =>
      h(Row, { key, message: m, index });
    return () =>
      h(
        Conversation,
        {
          "aria-label": "Conversation",
          messageCount: all.value.length,
          virtualize: props.virtualize,
          rowKey: (index: number) => all.value[index]?.id ?? String(index),
          controller,
          ...(props.navigation && {
            onVisibleRangeChange: (value: typeof range) => {
              range = value;
            },
          }),
          ...(props.turns && { turnStart: (index: number) => all.value[index]?.role === "user" }),
          ...(props.turns &&
            props.virtualize && { turnMarks: [0, 500, 998], turnPreview: turnPreviewFixture }),
          class: "m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]",
        },
        () => [
          h(ConversationViewport, null, () =>
            h(ConversationContent, null, {
              default: props.virtualize
                ? ({ state }: { state: { rows: { index: number }[] } }) =>
                    state.rows.flatMap((r) => {
                      const m = all.value[r.index];
                      return m ? [row(m, r.index, r.index)] : [];
                    })
                : () => [
                    ...all.value.map((m, i) => row(m, i)),
                    h(ConversationEmpty, { key: "empty" }, () => "No messages yet."),
                  ],
            }),
          ),
          h(ConversationJump),
          props.turns && props.virtualize ? h(ConversationMarks) : null,
        ],
      );
  },
});

const Remount = defineComponent({
  name: "Remount",
  setup() {
    const shown = shallowRef(true);
    const flush = useFlush();
    onMounted(() => expose({ kindRemount: () => flush(() => (shown.value = !shown.value)) }));
    return () => (shown.value ? h(Chat, { count: 31 }) : null);
  },
});

// Two threads in one virtualized conversation, switched by `positionKey`, each keeping its place in `restorePositions`.
const Restore = defineComponent({
  name: "Restore",
  props: { count: { type: Number, required: true } },
  setup(props) {
    const threads = shallowRef({ a: messages(0, props.count, "a"), b: messages(0, props.count, "b") });
    const thread = shallowRef<"a" | "b">("a");
    const late = shallowRef(false);
    const shown = shallowRef(true);
    const controller = createConversationController();
    const flush = useFlush();
    onMounted(() => {
      const restore: ConversationRestore = {
        show: (next) => flush(() => (thread.value = next)),
        showLate: (next) => {
          flush(() => {
            late.value = true;
            thread.value = next;
          });
          flush(() => (late.value = false));
        },
        remount: () => {
          flush(() => (shown.value = false));
          flush(() => (shown.value = true));
        },
        position: () => controller.position(),
        restore: (position) => controller.restore(position),
      };
      expose({
        kindRestore: restore,
        kindConversation: {
          append: (n = 1) => {
            const { a } = threads.value;
            threads.value = { ...threads.value, a: [...a, ...messages(a.length, n, "a")] };
          },
          stream: (chunk: string) => {
            const { a } = threads.value;
            threads.value = {
              ...threads.value,
              a: a.map((m, i) => (i === a.length - 1 ? { ...m, text: m.text + chunk } : m)),
            };
          },
        },
      });
    });
    return () => {
      if (!shown.value) return null;
      const list = late.value ? [] : threads.value[thread.value];
      return h(
        Conversation,
        {
          "aria-label": "Conversation",
          messageCount: list.length,
          virtualize: true,
          rowKey: (index: number) => list[index]?.id ?? String(index),
          positionKey: thread.value,
          positions: restorePositions,
          controller,
          class: "m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]",
        },
        () => [
          h(ConversationViewport, null, () =>
            h(ConversationContent, null, {
              default: ({ state }: { state: { rows: { index: number }[] } }) =>
                state.rows.flatMap((r) => {
                  const m = list[r.index];
                  return m ? [h(Row, { key: r.index, message: m, index: r.index })] : [];
                }),
            }),
          ),
          h(ConversationJump),
        ],
      );
    };
  },
});

// A virtualized conversation that loads older messages, two pages, as the reader nears the top.
const Earlier = defineComponent({
  name: "Earlier",
  setup() {
    const all = shallowRef(messages(0, 40));
    const hasEarlier = shallowRef(true);
    let older = 0;
    const pager = earlierPager(
      (n) => {
        const added = messages(older, n, "o");
        older += n;
        all.value = [...added, ...all.value];
      },
      () => (hasEarlier.value = false),
      () => (all.value = [...all.value, ...messages(all.value.length, 1, "n")]),
    );
    onMounted(() => expose({ kindEarlier: pager.handle }));
    return () =>
      h(
        Conversation,
        {
          "aria-label": "Conversation",
          messageCount: all.value.length,
          virtualize: true,
          rowKey: (index: number) => all.value[index]?.id ?? String(index),
          onLoadEarlier: pager.load,
          hasEarlier: hasEarlier.value,
          class: "m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]",
        },
        () => [
          h(ConversationViewport, null, () =>
            h(ConversationContent, null, {
              default: ({ state }: { state: { rows: { index: number }[] } }) => [
                h(ConversationEarlier, { key: "earlier" }),
                ...state.rows.flatMap((r) => {
                  const m = all.value[r.index];
                  return m ? [h(Row, { key: r.index, message: m, index: r.index })] : [];
                }),
              ],
            }),
          ),
          h(ConversationJump),
        ],
      );
  },
});

type View = { status: ConversationStatus; count: number; error?: string };

const States = defineComponent({
  name: "States",
  props: {
    initial: { type: String as PropType<ConversationStatus>, required: true },
    canRetry: { type: Boolean, default: true },
    overrides: Boolean,
    fallback: Boolean,
  },
  setup(props) {
    const view = shallowRef<View>({ status: props.initial, count: 0 });
    const composer = shallowRef<HTMLButtonElement>();
    const retry = retryRecorder();
    onMounted(() => {
      const states: ConversationStates = {
        set: (status, count = 0, error) => {
          view.value = { status, count, ...(error !== undefined && { error }) };
        },
        resolveRetry: retry.resolveRetry,
        rejectRetry: retry.rejectRetry,
        retries: retry.retries,
      };
      expose({ kindConversationStates: states });
    });
    return () => [
      props.fallback ? h("button", { type: "button", ref: composer }, "Composer") : null,
      h(
        Conversation,
        {
          "aria-label": "Conversation",
          ...(props.overrides && { role: "region", "aria-live": "off" }),
          ...(props.fallback && { focusFallback: () => composer.value }),
          messageCount: view.value.count,
          status: view.value.status,
          ...(view.value.error !== undefined && { error: view.value.error }),
          ...(props.canRetry && { onRetry: retry.onRetry }),
          class:
            "m-4 h-[28rem] w-[32rem] max-w-[calc(100%-2rem)] rounded-xl border border-[var(--kind-color-border)]",
        },
        () => [
          h(ConversationViewport, props.overrides ? { tabindex: "-1" } : null, () =>
            h(ConversationContent, null, () => [
              ...messages(0, view.value.count).map((m, i) => h(Row, { key: m.id, message: m, index: i })),
              h(ConversationSkeleton),
              h(ConversationLoading),
              h(ConversationError),
              h(ConversationEmpty, null, () => [
                h(ConversationEmptyTitle, null, () => "What can I help with?"),
                h(
                  ConversationEmptyDescription,
                  null,
                  () => "Ask about your code, your docs or your last deploy.",
                ),
              ]),
            ]),
          ),
          h(ConversationJump),
        ],
      ),
    ];
  },
});
</script>

<script setup lang="ts">
defineProps<{ variant: string; params: URLSearchParams }>();
</script>

<template>
  <Chat v-if="variant === 'chat'" :count="31" />
  <HostScroller v-else-if="variant === 'host-scroller'" />
  <Chat v-else-if="variant === 'empty'" :count="0" />
  <Chat v-else-if="variant === 'chat-10'" :count="10" />
  <Chat v-else-if="variant === 'chat-500'" :count="500" />
  <Chat v-else-if="variant === 'virtual'" :count="1000" virtualize />
  <Chat v-else-if="variant === 'navigation'" :count="1000" virtualize navigation />
  <Chat v-else-if="variant === 'turns'" :count="32" turns />
  <Chat v-else-if="variant === 'turns-virtual'" :count="1000" virtualize turns />
  <Remount v-else-if="variant === 'remount'" />
  <Restore v-else-if="variant === 'restore'" :count="restoreRows(params)" />
  <Earlier v-else-if="variant === 'earlier'" />
  <States v-else-if="variant === 'loading'" initial="loading" />
  <States v-else-if="variant === 'error'" initial="error" :overrides="params.has('overrides')" :fallback="params.has('fallback')" />
  <States v-else-if="variant === 'error-plain'" initial="error" :can-retry="false" />
  <States v-else-if="variant === 'welcome'" initial="ready" />
</template>
