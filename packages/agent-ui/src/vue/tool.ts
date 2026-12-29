import {
  type Highlight,
  TOOL_FILE_CHANGE,
  type ToolApprovalState,
  type ToolInputView,
  type ToolResult,
  toolFileChanges,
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
  detail: "span",
  "title-link": "span",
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
export const ToolTitleLink = parts.TitleLink;

/** The `heading`, the `label`, the call's `title` or the tool's name as words, with code as `code`, unless you fill the slot. */
export const ToolTitle = withDefault<{ title: string }>(parts.Title, "ToolTitle", ({ state }) =>
  withCode(state.title),
);

/** Secondary text shown beneath the title, unless you fill the slot. */
export const ToolDetail = withDefault<{ text: string }>(
  parts.Detail,
  "ToolDetail",
  ({ state }) => state.text,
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

/** Renders a call's result in place of its output code, like a web search's results as Sources. */
export type ToolResultRenderer = (result: ToolResult) => VNodeChild;
export type ToolResultRendererEntry = ToolResultRenderer | { render: ToolResultRenderer; chrome?: false };

type ResolvedToolResultRenderer = { render: ToolResultRenderer; chrome: boolean };

const resolveResultRenderer = (entry: ToolResultRendererEntry): ResolvedToolResultRenderer =>
  typeof entry === "function"
    ? { render: entry, chrome: true }
    : { render: entry.render, chrome: entry.chrome !== false };

/** Renders a call's input in place of its input code, like a search's query in words. */
export type ToolInputRenderer = (input: ToolInputView) => VNodeChild;

type ToolResultRenderers = Readonly<Record<string, ToolResultRendererEntry>>;
type ToolInputRenderers = Readonly<Record<string, ToolInputRenderer | false>>;
type ToolRenderers = { results: ToolResultRenderers; inputs: ToolInputRenderers };

const NO_RENDERERS: ToolRenderers = { results: {}, inputs: {} };
const toolResultsKey: InjectionKey<() => ToolRenderers> = Symbol("ToolResults");

/** Gives every Tool inside it a renderer for its result and input kind, beside any renderers around it. */
export const ToolResults = defineComponent({
  name: "ToolResults",
  props: {
    /** Renderers by result kind: a Tool's `resultKind`, else its call's name. */
    renderers: { type: Object as PropType<ToolResultRenderers> },
    /** Input renderers by the same kind, or `false` to leave that kind's input out. */
    inputs: { type: Object as PropType<ToolInputRenderers> },
  },
  setup(props, { slots }) {
    const outer = inject(toolResultsKey, () => NO_RENDERERS);
    const merged = computed(() => {
      const around = outer();
      return {
        results: { ...around.results, ...props.renderers },
        inputs: { ...around.inputs, ...props.inputs },
      };
    });
    provide(toolResultsKey, () => merged.value);
    return () => slots.default?.();
  },
});

const ToolInputBody = defineComponent({
  name: "ToolInputBody",
  props: { view: { type: Object as PropType<ToolInputView | undefined> } },
  setup(props, { slots }) {
    const renderers = inject(toolResultsKey, () => NO_RENDERERS);
    return () => {
      const { view } = props;
      const { inputs } = renderers();
      const render = view && Object.hasOwn(inputs, view.kind) ? inputs[view.kind] : undefined;
      return render && view ? render(view) : slots.default?.();
    };
  },
});

/**
 * The input as code, labeled "Partial" while it streams, with its copy button, unless you fill the slot or
 * `ToolResults` gives its kind an input renderer. The code block is named by the tool, like "search_docs input".
 */
export const ToolInput = withDefault<{
  label: string;
  code: string;
  streaming: boolean;
  highlight: Highlight | undefined;
  hasCommand: boolean;
  view: ToolInputView | undefined;
}>(parts.Input, "ToolInput", ({ state }) =>
  h(ToolInputBody, { view: state.view }, () => [
    heading("Input", "Partial", ToolInputCopy),
    ...(state.hasCommand ? [h(ToolCommand), h(ToolCommandToggle)] : []),
    h(toolCodeBlock, {
      "aria-label": state.label,
      code: state.code,
      language: "json",
      streaming: state.streaming,
      highlight: state.highlight,
    }),
  ]),
);

/**
 * Each changed file's path and line counts, with its diff under it when there is one. Tool draws a `"file-change"`
 * result this way unless `ToolResults` gives that kind a renderer.
 */
export const ToolFileChanges = defineComponent({
  name: "ToolFileChanges",
  props: {
    /** A `ToolFileChange` or a list of them. Anything else renders nothing. */
    value: { type: null as unknown as PropType<unknown> },
  },
  setup(props) {
    return () => {
      const rows = toolFileChanges(props.value);
      if (!rows) return null;
      return h(
        "ul",
        { "data-tool-file-changes": "" },
        rows.map((row, index) =>
          h("li", { key: `${index}:${row.path}`, "data-tool-file-change": "" }, [
            h("bdi", { "data-tool-file-path": "" }, row.path),
            row.added || row.removed
              ? h("span", {
                  "data-tool-file-counts": "",
                  "data-added": row.added || undefined,
                  "data-removed": row.removed || undefined,
                })
              : null,
            row.summary ? h("span", { "data-tool-file-summary": "" }, row.summary) : null,
            row.diff
              ? h(toolCodeBlock, { "aria-label": row.diffLabel, code: row.diff, language: "diff" })
              : null,
          ]),
        ),
      );
    };
  },
});

const ToolOutputBody = defineComponent({
  name: "ToolOutputBody",
  props: { result: { type: Object as PropType<ToolResult | undefined> } },
  setup(props, { slots }) {
    const renderers = inject(toolResultsKey, () => NO_RENDERERS);
    return () => {
      const { result } = props;
      const { results } = renderers();
      const entry = result && Object.hasOwn(results, result.kind) ? results[result.kind] : undefined;
      const renderer = entry && resolveResultRenderer(entry);
      if (renderer && result) {
        return [
          ...(renderer.chrome ? [heading("Output", "Preliminary", ToolOutputCopy)] : []),
          renderer.render(result),
        ];
      }
      if (result?.kind === TOOL_FILE_CHANGE && toolFileChanges(result.value))
        return [
          heading("Output", "Preliminary", ToolOutputCopy),
          h(ToolFileChanges, { value: result.value }),
        ];
      return [heading("Output", "Preliminary", ToolOutputCopy), slots.default?.()];
    };
  },
});

/**
 * The output, once there is one: through the result renderer `ToolResults` gives its kind, else file changes for the
 * `"file-change"` kind, else text as markdown and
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
}>(parts.Output, "ToolOutput", ({ state }) =>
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
);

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
  h("div", { "data-tool-header": "" }, [
    h(ToolTrigger, null, () => [
      h(ToolIcon),
      h("span", { "data-tool-title-group": "" }, [h(ToolTitle), h(ToolDetail)]),
      h(ToolMeta),
    ]),
    h(ToolTitleLink),
  ]),
  h(ToolContent, null, () => [h(ToolInput), h(ToolOutput), h(ToolError), h(ToolRetry)]),
  h(ToolApproval),
];

/**
 * A tool call as a step: its name and status, then its input, output or error, and its approval. A default slot
 * replaces the default parts.
 */
export const Tool = defineComponent({
  name: "Tool",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    const renderers = inject(toolResultsKey, () => NO_RENDERERS);
    return () => {
      const call = attrs.call as { name: string } | undefined;
      const kind = (attrs.resultKind ?? attrs["result-kind"] ?? call?.name) as string | undefined;
      const own = attrs.inputHidden ?? attrs["input-hidden"];
      const { inputs } = renderers();
      const inputHidden =
        own === undefined
          ? kind !== undefined && Object.hasOwn(inputs, kind) && inputs[kind] === false
          : own !== false;
      const { "input-hidden": _, ...rest } = attrs;
      return h(
        parts.Root as Component,
        { ...rest, inputHidden },
        {
          ...slots,
          default: slots.default ?? defaultParts,
        },
      );
    };
  },
}) as unknown as typeof parts.Root;
