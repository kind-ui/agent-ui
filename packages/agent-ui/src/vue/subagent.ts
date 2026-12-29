import {
  type SubagentPanelItem,
  subagentPanelDetails,
  subagentPanelPrimitive,
  subagentPreviewPrimitive,
  subagentPrimitive,
} from "@kind-ui/agent-ui/core";
import { Avatar, AvatarImage } from "@ui-sdk/vue/avatar";
import { createParts } from "@ui-sdk/vue/primitive";
import { type Component, computed, defineComponent, h, type PropType, type Slot, type VNodeChild } from "vue";
import { Markdown } from "./markdown.js";

const parts = createParts(subagentPrimitive, {
  root: "div",
  trigger: "button",
  avatar: "span",
  icon: "span",
  title: "span",
  meta: "span",
  link: "a",
  open: "button",
  progress: "p",
  content: "div",
  children: "div",
  cancel: "button",
  result: "div",
});

// A part whose default slot falls back to `fallback`, as React's default `children` do.
const withDefault = <State, Part extends Component = Component>(
  part: Part,
  name: string,
  fallback: (scope: { state: State }) => VNodeChild,
): Part =>
  defineComponent({
    name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => h(part as Component, attrs, { ...slots, default: slots.default ?? (fallback as Slot) });
    },
  }) as unknown as Part;

/** The bare root, for arranging the parts yourself. */
export const SubagentRoot = parts.Root;
export const SubagentTrigger = parts.Trigger;
export const SubagentIcon = parts.Icon;
export const SubagentContent = parts.Content;
export const SubagentChildren = parts.Children;

/** Your `avatar`, else a UI SDK Avatar of `avatarSrc`, unless you fill the slot. Rendered only with one of them. */
export const SubagentAvatar = withDefault<{ src: string | undefined; avatar: unknown }>(
  parts.Avatar,
  "SubagentAvatar",
  ({ state }) =>
    state.avatar !== undefined
      ? (state.avatar as VNodeChild)
      : h(Avatar, null, () => h(AvatarImage, { src: state.src, alt: "" })),
);

/** The `label`, else the `agentName`, unless you fill the slot. */
export const SubagentTitle = withDefault<{ title: string }>(
  parts.Title,
  "SubagentTitle",
  ({ state }) => state.title,
);

/**
 * The status in words, like "Working" or "Done in 12 s", or what needs attention, then the `model`, unless you fill
 * the slot.
 */
export const SubagentMeta = withDefault<{ label: string }>(
  parts.Meta,
  "SubagentMeta",
  ({ state }) => state.label,
);

/** A link to `href`, the subagent's own view. Reads "Open" unless you fill the slot. Rendered only with an `href`. */
export const SubagentLink = withDefault(parts.Link, "SubagentLink", () => "Open");

/** Calls `onOpen`. Reads "Open" unless you fill the slot. Rendered only with `onOpen` and no `href`. */
export const SubagentOpen = withDefault(parts.Open, "SubagentOpen", () => "Open");

/** The latest `progress`, unless you fill the slot. Rendered until the subagent completes. */
export const SubagentProgress = withDefault<{ progress: string }>(
  parts.Progress,
  "SubagentProgress",
  ({ state }) => state.progress,
);

/** Calls `onCancel`. Reads "Stop" unless you fill the slot. Rendered only while the subagent can be stopped. */
export const SubagentCancel = withDefault(parts.Cancel, "SubagentCancel", () => [
  h("span", {
    "data-kind-pending-mark": "",
    "data-status-mark": "",
    "data-status": "running",
    "aria-hidden": "true",
  }),
  "Stop",
]);

/** The `result` as markdown, unless you fill the slot. Rendered only once the status is `complete`. */
export const SubagentResult = withDefault<{ result: string }>(parts.Result, "SubagentResult", ({ state }) =>
  state.result ? h(Markdown, { source: state.result }) : null,
);

/**
 * A subagent's run: its status, name and avatar, Open while it has an `href` or `onOpen`, its latest `progress`, then
 * its own steps, a Stop button while `onCancel` is set, and its `result` once complete. Its default slot holds the
 * steps, like a `StepList` of `Tool`s; to arrange the parts yourself, use `SubagentRoot`.
 */
export const Subagent = defineComponent({
  name: "Subagent",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Root, attrs, {
        ...slots,
        default: () => [
          h(SubagentTrigger, null, () => [
            h(SubagentIcon),
            h(SubagentAvatar),
            h(SubagentTitle),
            h(SubagentMeta),
          ]),
          h(SubagentLink),
          h(SubagentOpen),
          h(SubagentProgress),
          h(SubagentContent, null, () => h(SubagentChildren, null, () => slots.default?.())),
          h(SubagentCancel),
          h(SubagentResult),
        ],
      });
  },
});

const panel = createParts(subagentPanelPrimitive, {
  root: "div",
  viewport: "div",
  list: "div",
  row: "div",
  empty: "p",
});
const preview = createParts(subagentPreviewPrimitive, {
  root: "div",
  trigger: "button",
  content: "div",
  mark: "span",
});

const stable = (render: () => VNodeChild) => ({ default: render, $stable: true });

const SubagentPanelRow = defineComponent({
  name: "SubagentPanelRow",
  props: { item: { type: Object as PropType<SubagentPanelItem>, required: true } },
  setup(props) {
    const details = computed(() => subagentPanelDetails(props.item));
    return () =>
      h(
        panel.Row,
        { value: props.item.id },
        stable(() =>
          h(
            preview.Root,
            { item: props.item },
            stable(() => [
              h(
                preview.Trigger,
                null,
                stable(() => [
                  h(preview.Mark),
                  h("span", { "data-subagent-title": "" }, props.item.title),
                  h("span", { "data-subagent-status": "" }, details.value.status),
                ]),
              ),
              h(
                preview.Content,
                null,
                stable(() => {
                  const { metadata, summary } = details.value;
                  return [
                    h("strong", props.item.title),
                    h("p", { "data-subagent-preview-meta": "" }, metadata),
                    summary && h("p", { "data-subagent-preview": "" }, summary),
                  ];
                }),
              ),
            ]),
          ),
        ),
      );
  },
});

/** A scrollable history of subagents, with a detail card on each row. */
export const SubagentPanel = withDefault(panel.Root, "SubagentPanel", () =>
  h(panel.Viewport, null, () => [
    h(panel.List as Component, null, {
      default: ({ state }: { state: { items: readonly SubagentPanelItem[] } }) =>
        state.items.map((item) => h(SubagentPanelRow, { key: item.id, item })),
    }),
    h(panel.Empty, null, () => "No subagents yet"),
  ]),
);
