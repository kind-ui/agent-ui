import { type ChangeSource, createFocusRecovery, type SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { hasOutput, type StepStatus, type ToolCall } from "../../types/index.js";
import { actionSource } from "../action-source.js";
import {
  type ApprovalPartOptions,
  type ApprovalPartState,
  type ApprovalState,
  approvalPart,
} from "../approval-part.js";
import { stepDuration } from "../chain-of-thought/open-steps.js";
import { createCopy } from "../clipboard.js";
import type { Highlight } from "../code-block/index.js";
import { definePrimitive } from "../define-primitive.js";
import { sanitizeUrl } from "../markdown/url.js";
import { createPendingAction } from "../pending.js";
import { type StepApi, stepAnnouncement } from "../step/base.js";
import { type LazyStepOptions, type LazyStepState, lazyStepBase } from "../step/lazy.js";
import { WORDS } from "../words.js";
import { humanizeToolName, toolCode, toolStatus, toolValue } from "./format.js";

/** What a `heading` function reads to word a call. */
export type ToolHeadingInput = {
  /** The tool's name, like `read_file`. */
  name: string;
  /** The call's input so far; partial while it streams. */
  input: unknown;
  status: StepStatus;
};

/** Why `onRetry` was called, and who caused it. */
export type ToolRetryDetails = { reason: "retry-press" | "imperative"; source: ChangeSource };

/** A call's title in words, from its status: "Reading `sign-in.ts`" while running, "Read `sign-in.ts`" when done. */
export type ToolHeading = (call: ToolHeadingInput) => string;

export type ToolOptions = Omit<LazyStepOptions, "status" | "label"> &
  ApprovalPartOptions & {
    /** The call to show, from the host. Update it as its input streams, its approval moves and its output arrives. */
    call?: ToolCall;
    /** Defaults to the call's: `error`, `cancelled`, `awaiting-input`, `complete` or `running`, as `toolStatus` reads it. */
    status?: StepStatus;
    /**
     * The title, in words, or a function of the call's status and input that words it, so it follows the call:
     * "Reading `sign-in.ts`", then "Read `sign-in.ts`". Code is in backticks. Defaults to the call's `title`, else
     * its name as words ("Search code"). Copy buttons, code blocks and the approval keep the tool's name.
     */
    heading?: string | ToolHeading;
    /** Secondary text beside the title, such as "+4 −1". */
    detail?: string;
    /** Destination for the Open link beside (not inside) the disclosure button. Unsafe URLs are ignored. */
    titleHref?: string;
    /**
     * Replaces the title and the tool's name in announcements, copy buttons, code blocks ("<label> input") and the
     * approval, so keep it a name. For a title in words, use `heading`.
     */
    label?: string;
    /** Shows the shell command above the input, with a four-line preview when it wraps. */
    command?: string;
    /** What went wrong, shown while the status is `error`. Without it, the tool shows "The tool failed." */
    error?: { message: string };
    /**
     * Called to run the failed call again: shows Retry beside its error while set. Retry stays unavailable while a
     * returned promise is pending, unless the status changes first.
     */
    onRetry?: ((details: ToolRetryDetails) => unknown) | undefined;
    /** Colors the input and output code, as Code Block's `highlight` does. */
    highlight?: Highlight;
    /**
     * The name a result renderer is registered under, like "web-search", so calls named differently by each backend
     * render their results the same way. Defaults to the call's `name`.
     */
    resultKind?: string | undefined;
    /** Whether Tool shows its output heading, badge and copy control. @default true */
    outputChrome?: boolean;
    /** Leaves the input out, for a call whose input says nothing a person reads, like a file edit's wire item. */
    inputHidden?: boolean;
  };

/** What an input renderer gets: the call's input, under the same kind as its result. */
export type ToolInputView<Input = unknown> = {
  /** The `resultKind`, else the call's name. */
  kind: string;
  /** The input's value, as the host passed it. */
  value: Input;
  /** The call. */
  call: ToolCall;
  /** Whether the input is still arriving. */
  streaming: boolean;
};

/** What a result renderer gets: the call's output, as the host passed it. */
export type ToolResult<Output = unknown> = {
  /** The `resultKind`, else the call's name. */
  kind: string;
  /** The output's value, `0`, `false`, `""` and `null` included. */
  value: Output;
  /** The call. */
  call: ToolCall;
  /** Whether the output may still change. */
  preliminary: boolean;
};

/** A plain renderer replaces the output content. `chrome: false` also replaces Tool's output controls. */
export type ToolResultEntry<Render> = Render | { render: Render; chrome: false };

/** The Confirmation the approval part renders. */
export type ToolApprovalState = ApprovalPartState;

export type ToolState = LazyStepState &
  ApprovalState & {
    /** The `heading`, else the `label`, else the call's `title`, else its name as words. Code is in backticks. */
    title: string;
    detail: string;
    titleHref: string | undefined;
    /** The `label`, else the tool's name, which copy buttons, code blocks and the approval use. */
    name: string;
    command: string;
    commandExpanded: boolean;
    commandClipped: boolean;
    /** The input code block's name, like "search_docs input", or "Input" without a title. */
    inputLabel: string;
    /** The output code block's name, like "search_docs output", or "Output" without a title. */
    outputLabel: string;
    /** The input as indented JSON, empty before any arrives. */
    input: string;
    /** Whether the input is still arriving, labeled "Partial". */
    inputStreaming: boolean;
    /** The input for an input renderer, `undefined` without a call. */
    inputView: ToolInputView | undefined;
    /** The `inputHidden` option. */
    inputHidden: boolean;
    /** How the output shows, or `undefined` while there is none. */
    output: "markdown" | "code" | undefined;
    outputChrome: boolean;
    /** The output as markdown or code, `0`, `false`, `""` and `null` included. */
    outputText: string;
    /** Whether the output may still change, labeled "Preliminary". */
    outputPreliminary: boolean;
    /** The output for a result renderer, `undefined` while there is none. */
    result: ToolResult | undefined;
    /** The call's outcome, so a denial is announced apart from a cancellation. */
    outcome: ToolCall["outcome"];
    /** The `error` message, else "The tool failed." */
    errorMessage: string;
    /** The `highlight` option. */
    highlight: Highlight | undefined;
    /** Whether `onRetry` is set. */
    canRetry: boolean;
    /** Whether `onRetry`'s promise is pending. */
    retryPending: boolean;
    /** True for 2 s after the input is copied. */
    inputCopied: boolean;
    /** True for 2 s after the output is copied. */
    outputCopied: boolean;
  };

export type ToolApi = StepApi & {
  /** Copies the input as shown, and resolves with whether the clipboard write went through. Only while there is input. */
  readonly copyInput: (() => Promise<boolean>) | undefined;
  /** Copies the output as shown, and resolves with whether the clipboard write went through. Only while there is output. */
  readonly copyOutput: (() => Promise<boolean>) | undefined;
  /** Calls `onRetry`. Offered while it's set, the call failed and no retry is on its way. */
  readonly retry: ((event?: Event) => void) | undefined;
  /** Moves focus to the trigger when Retry leaves while focused. */
  retryRecovery: ReturnType<typeof createFocusRecovery>;
  /** Hands the approval part its Confirmation's props. Called by the approval slot. */
  approvalState: (state: ToolState) => ToolApprovalState;
  toggleCommand: () => void;
  commandRecovery: ReturnType<typeof createFocusRecovery>;
};

type ToolSlot<Public extends object = Record<never, never>> = SlotDefinition<
  ToolState,
  ToolApi,
  BaseSlotProps,
  Public
>;

type ToolSlots = {
  root: ToolSlot;
  trigger: ToolSlot;
  icon: ToolSlot;
  title: ToolSlot<{ title: string }>;
  detail: ToolSlot<{ text: string }>;
  "title-link": ToolSlot;
  meta: ToolSlot<{ duration: string }>;
  approval: ToolSlot<ToolApprovalState>;
  content: ToolSlot;
  command: ToolSlot<{ command: string }>;
  "command-toggle": ToolSlot<{ label: string }>;
  input: ToolSlot<{
    label: string;
    code: string;
    streaming: boolean;
    highlight: Highlight | undefined;
    hasCommand: boolean;
    view: ToolInputView | undefined;
  }>;
  "input-copy": ToolSlot;
  output: ToolSlot<{
    label: string;
    kind: "markdown" | "code";
    text: string;
    preliminary: boolean;
    chrome: boolean;
    highlight: Highlight | undefined;
    result: ToolResult | undefined;
  }>;
  "output-copy": ToolSlot;
  error: ToolSlot<{ message: string }>;
  retry: ToolSlot;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ToolPrimitive = ReturnType<typeof definePrimitive<ToolOptions, ToolState, ToolApi, ToolSlots>>;

const base = lazyStepBase<ToolState, ToolApi, ToolOptions>({
  kind: "tool",
  // Spec §4.1: a denial and a cancellation are separate outcomes, though both show as `cancelled`.
  announcement: (status, title, state) =>
    state.outcome === "denied" && status === "cancelled"
      ? `${title} denied`
      : stepAnnouncement(status, title),
  status: (options) => (options.call ? toolStatus(options.call) : "pending"),
});

const statusOf = (options: ToolOptions) =>
  options.status ?? (options.call ? toolStatus(options.call) : "pending");

// One object per input and per output, so a render that keeps the call renders no input or result again.
const inputs = new WeakMap<object, ToolInputView>();
const inputOf = (call: ToolCall, resultKind?: string) => {
  const kind = resultKind ?? call.name;
  const cached = inputs.get(call.input);
  if (cached?.kind === kind && cached.call === call) return cached;
  const view: ToolInputView = {
    kind,
    value: call.input.value,
    call,
    streaming: call.input.state === "streaming",
  };
  inputs.set(call.input, view);
  return view;
};

const results = new WeakMap<object, ToolResult>();
const resultOf = (call: ToolCall & { output: NonNullable<ToolCall["output"]> }, resultKind?: string) => {
  const kind = resultKind ?? call.name;
  const cached = results.get(call.output);
  if (cached?.kind === kind && cached.call === call) return cached;
  const result: ToolResult = {
    kind,
    value: call.output.value,
    call,
    preliminary: call.output.state === "preliminary",
  };
  results.set(call.output, result);
  return result;
};

// Reads options by name, since on Web Components `@ui-sdk/web` fills in the callbacks on read.
const presentation = (options: ToolOptions) => {
  const { call, label, heading, error, highlight } = options;
  const output = call && hasOutput(call) ? toolValue(call.output.value) : undefined;
  const name = label ?? call?.name ?? "";
  const worded =
    typeof heading === "function"
      ? call && heading({ name: call.name, input: call.input.value, status: statusOf(options) })
      : heading;
  return {
    ...approvalPart.presentation(call?.approval, options),
    title: worded || label || call?.title || (call ? humanizeToolName(call.name) : ""),
    detail: options.detail ?? "",
    titleHref: options.titleHref ? (sanitizeUrl(options.titleHref) ?? undefined) : undefined,
    name,
    command: options.command ?? "",
    // Named by the tool, so agents and screen readers can tell one tool's input from another's.
    inputLabel: name ? `${name} input` : "Input",
    outputLabel: name ? `${name} output` : "Output",
    input: call?.input.value === undefined ? "" : toolCode(call.input.value),
    inputStreaming: call?.input.state === "streaming",
    inputView: call ? inputOf(call, options.resultKind) : undefined,
    inputHidden: options.inputHidden === true,
    output: output?.kind,
    outputChrome: options.outputChrome !== false,
    outputText: output ? (output.kind === "markdown" ? output.text : output.code) : "",
    outputPreliminary: call?.output?.state === "preliminary",
    result: call && hasOutput(call) ? resultOf(call, options.resultKind) : undefined,
    outcome: call?.outcome,
    errorMessage: error?.message ?? "The tool failed.",
    highlight,
    canRetry: options.onRetry !== undefined,
  };
};

const copyAttrs = (name: string, copied: boolean) => ({
  type: "button",
  "data-kind-icon-button": "",
  "aria-label": `Copy ${name}`,
  "data-copied": copied ? "" : undefined,
});

export const toolPrimitive: ToolPrimitive = definePrimitive<ToolOptions, ToolState, ToolApi, ToolSlots>({
  name: "kind-tool",
  ...base,
  options: {
    ...base.options,
    call: "value",
    heading: "value",
    detail: "string",
    titleHref: "string",
    resultKind: "string",
    outputChrome: "boolean",
    inputHidden: "boolean",
    command: "string",
    error: "value",
    highlight: "value",
    onRetry: "action",
    ...approvalPart.options,
  },
  state: (options) => ({
    ...base.state(options),
    ...presentation(options),
    inputCopied: false,
    outputCopied: false,
    retryPending: false,
    commandExpanded: false,
    commandClipped: false,
  }),
  sync: (options) => ({ ...base.sync(options), ...presentation(options) }),
  api: (context) => {
    const { store } = context;
    const copyInput = createCopy(context, "inputCopied");
    const copyOutput = createCopy(context, "outputCopied");
    const approvalState = approvalPart.approvalState<ToolState>(context, {
      question: (state) => (state.name ? `Allow \`${state.name}\`?` : WORDS.allowThisTool),
    });
    const pendingRetry = createPendingAction(context, { state: "retryPending" });
    let status = store.get().status;
    let command = context.options().command;
    // A new status answers a retry still pending. A host may write a repeat failure without one, so a settled retry
    // locks nothing.
    context.onOptions((options) => {
      if (options.command !== command) {
        command = options.command;
        store.set({ commandExpanded: false });
      }
      const next = statusOf(options);
      if (next === status) return;
      status = next;
      pendingRetry.release();
    });
    const retry = (event?: Event) => {
      const call = context.options().onRetry;
      if (!call) return;
      const reason = event ? "retry-press" : "imperative";
      void pendingRetry.run(() => call({ reason, source: actionSource(event, reason) }));
    };
    return {
      ...base.api(context),
      toggleCommand: () => store.set({ commandExpanded: !store.get().commandExpanded }),
      commandRecovery: createFocusRecovery({
        fallback: () => context.element("input-copy") ?? context.element("trigger") ?? undefined,
      }),
      get retry() {
        const { canRetry, status, retryPending } = store.get();
        return canRetry && status === "error" && !retryPending ? retry : undefined;
      },
      retryRecovery: createFocusRecovery({
        fallback: () => context.element("trigger") ?? undefined,
      }),
      get copyInput() {
        const { input, inputHidden } = store.get();
        return input === "" || inputHidden ? undefined : () => copyInput(input);
      },
      get copyOutput() {
        const { output, outputText, outputChrome } = store.get();
        return output === undefined || !outputChrome ? undefined : () => copyOutput(outputText);
      },
      approvalState,
    };
  },
  slots: (slot) => {
    const { root, trigger, icon, title, meta, content } = base.slots(slot);
    return {
      root,
      trigger,
      icon,
      title: slot<BaseSlotProps, { title: string }>({ ...title, state: (state) => ({ title: state.title }) }),
      detail: slot<BaseSlotProps, { text: string }>({
        present: (state) => state.detail !== "",
        state: (state) => ({ text: state.detail }),
        attrs: () => ({ "data-step-part": "meta" }),
      }),
      "title-link": slot({
        present: (state) => !!state.titleHref,
        attrs: (state) => ({ href: state.titleHref }),
      }),
      meta: slot<BaseSlotProps, { duration: string }>({
        ...meta,
        present: (state) =>
          state.stalled ||
          (state.status === "running" && state.startedAt !== undefined) ||
          stepDuration(state.durationSeconds) !== "",
        state: (state) => ({ duration: stepDuration(state.durationSeconds) }),
      }),
      // Outside the content, so a request shows while the tool is closed, and its outcome stays once decided.
      approval: slot<BaseSlotProps, ToolApprovalState>(approvalPart.slot<ToolState, ToolApi>()),
      content,
      command: slot<BaseSlotProps, { command: string }>({
        present: (state) => state.command !== "",
        attrs: (state, part) => ({
          id: `${part.id}-command`,
          "data-expanded": state.commandExpanded ? "" : undefined,
        }),
        state: (state) => ({ command: state.command }),
        bind: (el, { store }) => {
          let frame = 0;
          const measure = () => {
            if (frame) return;
            frame = requestAnimationFrame(() => {
              frame = 0;
              const { commandExpanded, commandClipped } = store.get();
              if (commandExpanded) return;
              const height = el.clientHeight;
              if (height === 0) return;
              const clipped = el.scrollHeight > height + 1;
              if (clipped !== commandClipped) store.set({ commandClipped: clipped });
            });
          };
          const observer = new ResizeObserver(measure);
          observer.observe(el);
          const contents = new MutationObserver(measure);
          contents.observe(el, { childList: true, characterData: true, subtree: true });
          return () => {
            contents.disconnect();
            observer.disconnect();
            cancelAnimationFrame(frame);
          };
        },
      }),
      "command-toggle": slot<BaseSlotProps, { label: string }>({
        present: (state) => state.command !== "" && (state.commandClipped || state.commandExpanded),
        role: "button",
        focus: "native",
        press: ({ api }) => api.toggleCommand(),
        attrs: (state, part) => ({
          type: "button",
          "aria-controls": `${part.id}-command`,
          "aria-expanded": `${state.commandExpanded}`,
          "data-kind-button": "ghost",
          "data-kind-size": "sm",
        }),
        state: (state) => ({ label: state.commandExpanded ? "Show less" : "Show more" }),
        bind: (el, part) => part.api.commandRecovery.bind(el, part),
      }),
      input: slot<
        BaseSlotProps,
        {
          label: string;
          code: string;
          streaming: boolean;
          highlight: Highlight | undefined;
          hasCommand: boolean;
          view: ToolInputView | undefined;
        }
      >({
        present: (state) => !state.inputHidden,
        state: (state) => ({
          label: state.inputLabel,
          code: state.input,
          streaming: state.inputStreaming,
          highlight: state.highlight,
          hasCommand: state.command !== "",
          view: state.inputView,
        }),
        attrs: (state) => ({ "data-state": state.inputStreaming ? "streaming" : "ready" }),
      }),
      "input-copy": slot({
        present: (state) => state.input !== "" && !state.inputHidden,
        role: "button",
        focus: "native",
        press: ({ api }) => void api.copyInput?.(),
        attrs: (state) => copyAttrs(state.name ? state.inputLabel : "input", state.inputCopied),
      }),
      output: slot<
        BaseSlotProps,
        {
          label: string;
          kind: "markdown" | "code";
          text: string;
          preliminary: boolean;
          chrome: boolean;
          highlight: Highlight | undefined;
          result: ToolResult | undefined;
        }
      >({
        present: (state) => state.output !== undefined,
        state: (state) => ({
          label: state.outputLabel,
          kind: state.output ?? "code",
          text: state.outputText,
          preliminary: state.outputPreliminary,
          chrome: state.outputChrome,
          highlight: state.highlight,
          result: state.result,
        }),
        attrs: (state) => ({
          "data-state": state.outputPreliminary ? "preliminary" : "available",
          "data-kind": state.output,
          "data-output-chrome": state.outputChrome ? undefined : "none",
        }),
      }),
      "output-copy": slot({
        present: (state) => state.outputChrome && state.output !== undefined,
        role: "button",
        focus: "native",
        press: ({ api }) => void api.copyOutput?.(),
        attrs: (state) => copyAttrs(state.name ? state.outputLabel : "output", state.outputCopied),
      }),
      error: slot<BaseSlotProps, { message: string }>({
        present: (state) => state.status === "error",
        state: (state) => ({ message: state.errorMessage }),
      }),
      retry: slot({
        role: "button",
        focus: "native",
        present: (state) => state.canRetry && state.status === "error",
        press: ({ api }, event) => api.retry?.(event),
        attrs: (state) => ({
          type: "button",
          "aria-disabled": state.retryPending ? "true" : undefined,
          "data-pending": state.retryPending ? "" : undefined,
          "data-kind-button": "secondary",
          "data-kind-size": "sm",
        }),
        bind: (el, part) => part.api.retryRecovery.bind(el, part),
      }),
    };
  },
  agent: { actions: ["expand", "collapse", "copyInput", "copyOutput", "retry"] },
});
