import type { SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import type { StepStatus } from "../../types/index.js";
import { definePrimitive } from "../define-primitive.js";
import type { MarkdownExtension } from "../markdown/index.js";
import type { MarkdownComponentMap } from "../markdown-view/index.js";
import type { StepApi } from "../step/base.js";
import { type LazyStepOptions, type LazyStepState, lazyStepBase } from "../step/lazy.js";

export type ReasoningOptions = Omit<LazyStepOptions, "label" | "durationSeconds"> & {
  /** The model's thoughts so far, as markdown. Appending parses only the blocks that changed. */
  text?: string;
  /** Syntax beyond GitHub Flavored Markdown for the thoughts, as Markdown's `extensions`: read when the content mounts. */
  extensions?: MarkdownExtension[];
  /** What renders links, images, inline code and code blocks in the thoughts, as Markdown's `components`. */
  components?: MarkdownComponentMap;
  /**
   * Replaces the title, "Thinking", "Thought for N s", "Thinking failed" or "Thinking stopped", and is announced on
   * completion, so name the outcome in it. A failure or a stop still announces "Thinking failed" or "Thinking
   * stopped".
   */
  label?: string;
  /**
   * How long the model thought, shown as "Thought for N s" once done. Set it with or before `status`, so the
   * summary announced on completion has it. Also written as `--kind-step-duration`.
   */
  durationSeconds?: number;
};

export type ReasoningState = LazyStepState & {
  /** The `label`, or "Thinking" until the step is done and then "Thought for N s", "Thinking failed" or "Thinking stopped". */
  title: string;
  /** The markdown the content renders, from `text`. */
  text: string;
  /** The `extensions` option. */
  extensions: MarkdownExtension[] | undefined;
  /** The `components` option. */
  components: MarkdownComponentMap | undefined;
};

type ReasoningSlot<Public extends object = Record<never, never>> = SlotDefinition<
  ReasoningState,
  StepApi,
  BaseSlotProps,
  Public
>;

/** What the content part hands its children: the thoughts, whether they stream, and Markdown's options. */
type ReasoningContentState = {
  text: string;
  streaming: boolean;
  extensions: MarkdownExtension[] | undefined;
  components: MarkdownComponentMap | undefined;
};

type ReasoningSlots = {
  root: ReasoningSlot;
  trigger: ReasoningSlot;
  icon: ReasoningSlot;
  title: ReasoningSlot<{ title: string }>;
  content: ReasoningSlot<ReasoningContentState>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ReasoningPrimitive = ReturnType<
  typeof definePrimitive<ReasoningOptions, ReasoningState, StepApi, ReasoningSlots>
>;

const THINKING: ReadonlySet<StepStatus> = new Set(["pending", "running", "awaiting-input"]);

const ENDED: Partial<Record<StepStatus, string>> = {
  error: "Thinking failed",
  cancelled: "Thinking stopped",
};

/**
 * "Thinking" until the status is done, then "Thought for N s", rounded and at least 1, or "Thought" without one; a
 * failure or a stop reads "Thinking failed" or "Thinking stopped".
 */
export const reasoningTitle = (status: StepStatus, durationSeconds?: number): string => {
  if (THINKING.has(status)) return "Thinking";
  const ended = ENDED[status];
  if (ended) return ended;
  return durationSeconds === undefined || !Number.isFinite(durationSeconds)
    ? "Thought"
    : `Thought for ${Math.max(1, Math.round(durationSeconds))} s`;
};

const base = lazyStepBase<ReasoningState>({
  kind: "reasoning",
  announcement: (status, _title, state) => (status === "complete" ? state.title : ENDED[status]),
});

const presentation = (options: ReasoningOptions) => ({
  title: options.label ?? reasoningTitle(options.status ?? "pending", options.durationSeconds),
  text: options.text ?? "",
  extensions: options.extensions,
  components: options.components,
});

export const reasoningPrimitive: ReasoningPrimitive = definePrimitive<
  ReasoningOptions,
  ReasoningState,
  StepApi,
  ReasoningSlots
>({
  name: "kind-reasoning",
  ...base,
  options: { ...base.options, text: "string", extensions: "value", components: "value" },
  state: (options) => ({ ...base.state(options), ...presentation(options) }),
  sync: (options) => ({ ...base.sync(options), ...presentation(options) }),
  slots: (slot) => {
    const { root, trigger, icon, title, content } = base.slots(slot);
    return {
      root,
      trigger,
      icon,
      title: slot<BaseSlotProps, { title: string }>({ ...title, state: (state) => ({ title: state.title }) }),
      content: slot<BaseSlotProps, ReasoningContentState>({
        ...content,
        state: (state) => ({
          text: state.text,
          streaming: state.status === "running",
          extensions: state.extensions,
          components: state.components,
        }),
      }),
    };
  },
});
