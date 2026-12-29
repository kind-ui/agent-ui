import {
  codeSpans,
  type StepGroupOptions,
  stepGroupHeaderPrimitive,
  stepGroupPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { type Component, defineComponent, h, type PropType, type Slot, type VNodeChild } from "vue";

const parts = createParts(stepGroupPrimitive, {
  root: "div",
  trigger: "button",
  icon: "span",
  title: "span",
  meta: "span",
  content: "div",
  children: "div",
  viewport: "div",
  rows: "div",
  row: "div",
});

const header = createParts(stepGroupHeaderPrimitive, {
  root: "div",
  trigger: "button",
  icon: "span",
  title: "span",
  meta: "span",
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

// Text with its backticks as `code`.
const withCode = (text: string) =>
  codeSpans(text).map((piece, index) => (index % 2 ? h("code", piece) : piece));

export const StepGroupHeaderTrigger = header.Trigger;
/** The header's status mark. Leave it out for an icon of your own. */
export const StepGroupHeaderIcon = header.Icon;
/** The work in words, with code as `code`, unless you fill the default slot. */
export const StepGroupHeaderTitle = withDefault<{ title: string }>(
  header.Title,
  "StepGroupHeaderTitle",
  ({ state }) => withCode(state.title),
);
/** "3 of 5", "1 waiting" or the duration, unless you fill the default slot. */
export const StepGroupHeaderMeta = withDefault<{ meta: string }>(
  header.Meta,
  "StepGroupHeaderMeta",
  ({ state }) => state.meta,
);

export type StepGroupHeaderProps = InstanceType<typeof header.Root>["$props"];

/**
 * A disclosure for work rows rendered elsewhere by the host. Fill the default slot, a `StepGroupHeaderTrigger` holding
 * the parts, your own icon or a trailing time among them, to arrange it yourself.
 */
export const StepGroupHeader = defineComponent({
  name: "StepGroupHeader",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(header.Root, attrs, {
        ...slots,
        default:
          slots.default ??
          (() =>
            h(StepGroupHeaderTrigger, null, () => [
              h(StepGroupHeaderIcon),
              h(StepGroupHeaderTitle),
              h(StepGroupHeaderMeta),
            ])),
      });
  },
}) as unknown as typeof header.Root;

/** The bare root, for arranging the parts yourself. */
export const StepGroupRoot = parts.Root;
export const StepGroupTrigger = parts.Trigger;
export const StepGroupIcon = parts.Icon;
export const StepGroupContent = parts.Content;
export const StepGroupChildren = parts.Children;
export const StepGroupViewport = parts.Viewport;
export const StepGroupRows = parts.Rows;
export const StepGroupRow = parts.Row;

/** The work in words, with code as `code`, unless you fill the slot. */
export const StepGroupTitle = withDefault<{ title: string }>(parts.Title, "StepGroupTitle", ({ state }) =>
  withCode(state.title),
);

/** "3 of 5", "1 waiting", "1 failed · 41 sec" or the duration, unless you fill the slot. */
export const StepGroupMeta = withDefault<{ meta: string }>(
  parts.Meta,
  "StepGroupMeta",
  ({ state }) => state.meta,
);

/**
 * One line that names a turn's work and opens to its content. Its default slot is that content, the host's own steps
 * or anything else; to arrange the parts yourself, use `StepGroupRoot`.
 */
export const StepGroup = defineComponent({
  name: "StepGroup",
  inheritAttrs: false,
  props: {
    virtualize: Boolean,
    onRowsChange: Function as PropType<StepGroupOptions["onRowsChange"]>,
  },
  setup(props, { attrs, slots }) {
    return () =>
      h(
        parts.Root,
        { ...attrs, ...props },
        {
          ...slots,
          default: () => [
            h(StepGroupTrigger, null, () => [h(StepGroupIcon), h(StepGroupTitle), h(StepGroupMeta)]),
            h(StepGroupContent, null, () => h(StepGroupChildren, null, () => slots.default?.())),
          ],
        },
      );
  },
});
