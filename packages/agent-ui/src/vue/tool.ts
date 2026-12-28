import {
  type Highlight,
  type ToolApprovalState,
  type ToolResult,
  toolPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import {
  type Component,
  computed,
  defineComponent,
  h,
  type InjectionKey,
  inject,
  type PropType,
  provide,
  type Slot,
  type VNodeChild,
} from "vue";
import { toolCodeBlock } from "./code-block.js";
import { Confirmation, withCode } from "./confirmation.js";
import { Markdown } from "./markdown.js";

const parts = createParts(toolPrimitive, {
  root: "div",
  trigger: "button",
  icon: "span",
  title: "span",
  meta: "span",
  approval: "span",
  content: "div",
  command: "pre",
  "command-toggle": "button",
  input: "div",
  "input-copy": "button",
  output: "div",
  "output-copy": "button",
  error: "p",
  retry: "button",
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

export const ToolTrigger = parts.Trigger;
export const ToolIcon = parts.Icon;
export const ToolContent = parts.Content;
export const ToolInputCopy = parts.InputCopy;
export const ToolOutputCopy = parts.OutputCopy;

/** The `heading`, the `label`, the call's `title` or the tool's name as words, with code as `code`, unless you fill the slot. */
export const ToolTitle = withDefault<{ title: string }>(parts.Title, "ToolTitle", ({ state }) =>
  withCode(state.title),
);

/**
 * A Confirmation for the call's approval while it has one: Deny, Always allow and Approve while `onDeny`,
 * `onAlwaysAllow` and `onApprove` are set and the request is open, then what was decided. Fill the slot to render it yourself.
 */
// Slot state is a proxy with no keys of its own, so the Confirmation's props are read one by one.
export const ToolApproval = withDefault<ToolApprovalState>(parts.Approval, "ToolApproval", ({ state }) =>
  h(Confirmation, {
    approval: state.approval,
    label: state.label,
    onApprove: state.onApprove,
    onDeny: state.onDeny,
    onAlwaysAllow: state.onAlwaysAllow,
    reason: state.reason,
    approveLabel: state.approveLabel,
    alwaysLabel: state.alwaysLabel,
    alwaysTarget: state.alwaysTarget,
    alwaysScope: state.alwaysScope,
    alwaysDetail: state.alwaysDetail,
    risk: state.risk,
    riskText: state.riskText,
    focusFallback: state.focusFallback,
    motion: state.motion,
  }),
);

const heading = (text: string, badge: string, copy: Component) =>
  h("div", { "data-tool-heading": "" }, [
    text,
    h("span", { "data-tool-badge": "", "data-kind-badge": "" }, badge),
    h(copy),
  ]);

export const ToolCommand = withDefault<{ command: string }>(
  parts.Command,
  "ToolCommand",
  ({ state }) => state.command,
);

export const ToolCommandToggle = withDefault<{ label: string }>(
  parts.CommandToggle,
  "ToolCommandToggle",
  ({ state }) => state.label,
);

/**
 * The input as code, labeled "Partial" while it streams, with its copy button, unless you fill the slot. The code
 * block is named by the tool, like "search_docs input".
 */
export const ToolInput = withDefault<{
  label: string;
  code: string;
  streaming: boolean;
  highlight: Highlight | undefined;
  hasCommand: boolean;
}>(parts.Input, "ToolInput", ({ state }) => [
  heading("Input", "Partial", ToolInputCopy),
  ...(state.hasCommand ? [h(ToolCommand), h(ToolCommandToggle)] : []),
  h(toolCodeBlock, {
    "aria-label": state.label,
    code: state.code,
    language: "json",
    streaming: state.streaming,
    highlight: state.highlight,
  }),
]);

/** Renders a call's result in place of its output code, like a web search's results as Sources. */
export type ToolResultRenderer = (result: ToolResult) => VNodeChild;

type ToolResultRenderers = Readonly<Record<string, ToolResultRenderer>>;

const toolResultsKey: InjectionKey<() => ToolResultRenderers> = Symbol("ToolResults");

/** Gives every Tool inside it a renderer for its result kind, beside any renderers around it. */
export const ToolResults = defineComponent({
  name: "ToolResults",
  props: {
    /** Renderers by result kind: a Tool's `resultKind`, else its call's name. */
    renderers: { type: Object as PropType<ToolResultRenderers>, required: true },
  },
  setup(props, { slots }) {
    const outer = inject(toolResultsKey, (): ToolResultRenderers => ({}));
    const merged = computed(() => ({ ...outer(), ...props.renderers }));
    provide(toolResultsKey, () => merged.value);
    return () => slots.default?.();
  },
});

const ToolOutputBody = defineComponent({
  name: "ToolOutputBody",
  props: { result: { type: Object as PropType<ToolResult | undefined> } },
  setup(props, { slots }) {
    const renderers = inject(toolResultsKey, (): ToolResultRenderers => ({}));
    return () => {
      const { result } = props;
      const all = renderers();
      return result && Object.hasOwn(all, result.kind) ? all[result.kind]?.(result) : slots.default?.();
    };
  },
});

/**
 * The output, once there is one: through the result renderer `ToolResults` gives its kind, else text as markdown and
 * any other value as code. Labeled "Preliminary" until it's final, with its copy button, unless you fill the slot.
 * The code block is named by the tool, like "search_docs output".
 */
export const ToolOutput = withDefault<{
  label: string;
  kind: "markdown" | "code";
  text: string;
  preliminary: boolean;
  highlight: Highlight | undefined;
  result: ToolResult | undefined;
}>(parts.Output, "ToolOutput", ({ state }) => [
  heading("Output", "Preliminary", ToolOutputCopy),
  h(ToolOutputBody, { result: state.result }, () =>
    state.kind === "markdown"
      ? h(Markdown, { source: state.text, streaming: state.preliminary, highlight: state.highlight })
      : h(toolCodeBlock, {
          "aria-label": state.label,
          code: state.text,
          language: "json",
          streaming: state.preliminary,
          highlight: state.highlight,
        }),
  ),
]);

/** How long the call took, as "N s", unless you fill the slot. Rendered only with `durationSeconds`. */
export const ToolMeta = withDefault<{ duration: string }>(
  parts.Meta,
  "ToolMeta",
  ({ state }) => state.duration,
);

/** The `error` message while the status is `error`, unless you fill the slot. */
export const ToolError = withDefault<{ message: string }>(
  parts.Error,
  "ToolError",
  ({ state }) => state.message,
);

/** Runs the failed call again: shown while the call failed and `onRetry` is set. "Retry", unless you fill the slot. */
export const ToolRetry = withDefault(parts.Retry, "ToolRetry", () => "Retry");

const defaultParts = () => [
  h(ToolTrigger, null, () => [h(ToolIcon), h(ToolTitle), h(ToolMeta)]),
  h(ToolContent, null, () => [h(ToolInput), h(ToolOutput), h(ToolError), h(ToolRetry)]),
  h(ToolApproval),
];

/**
 * A tool call as a step: its name and status, then its input, output or error, and its approval. A default slot
 * replaces the default parts.
 */
export const Tool = withDefault(parts.Root, "Tool", defaultParts);
