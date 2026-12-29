import { type ActionDetails, announce, createFocusRecovery, type SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import type { StepStatus } from "../../types/index.js";
import { actionSource } from "../action-source.js";
import { stepDuration } from "../chain-of-thought/open-steps.js";
import { definePrimitive } from "../define-primitive.js";
import { sanitizeUrl } from "../markdown/url.js";
import { createPendingAction } from "../pending.js";
import { type StepApi, type StepOptions, type StepState, stepAnnouncement, stepBase } from "../step/base.js";
import { WORDS } from "../words.js";

export { avatarInitials } from "../avatar.js";

export type SubagentOptions = StepOptions & {
  /** The subagent's name: the title, unless `label` replaces it. Without one, the title is "Subagent". */
  agentName?: string;
  /** A small round image after the status mark. Without it, the header shows no avatar. */
  avatarSrc?: string;
  /**
   * Your own avatar in place of an image: a React node, a Vue node, a Svelte snippet, a Solid element or a DOM
   * element on Web Components. Wins over `avatarSrc`. Keep it decorative, since the title names the subagent.
   */
  avatar?: unknown;
  /** The subagent's final answer, as markdown, shown once the status is `complete`. */
  result?: string;
  /** The model it runs on, like "GPT-5 · High", shown in the meta after the status. */
  model?: string | undefined;
  /**
   * The latest progress, like "Reading `auth.ts`", shown as one line under the header while the subagent runs. Pass
   * it, even empty, from the start, so the line keeps its place and the content under it never moves.
   */
  progress?: string | undefined;
  /**
   * Why the subagent needs a person, like "Waiting for approval". While set, its mark asks for input, the meta says
   * it, and it's announced.
   */
  attention?: string | undefined;
  /** Where the subagent's own view lives, like its thread. Shows Open as a link. Only `http`, `https` and `mailto`. */
  href?: string | undefined;
  /**
   * Called when Open is pressed. Shows Open as a button while set and there's no `href`; with one, the link calls it
   * too.
   */
  onOpen?: ((details: ActionDetails) => unknown) | undefined;
  /**
   * Called when the subagent is stopped. Shows the Stop button while set and the subagent hasn't finished. Return
   * a promise to keep Stop pending until it settles: a rejection makes it available again.
   */
  onCancel?: (() => unknown) | undefined;
  /**
   * Whether an agent needs a person to approve its actions on the subagent. UI SDK marks a whole component, so
   * `expand` and `collapse` ask too.
   * @default true
   */
  agentConfirm?: boolean;
};

export type SubagentState = StepState & {
  /** The `label`, else the `agentName`, else "Subagent". */
  title: string;
  /** The `agentName`. */
  agentName: string;
  /** The `avatarSrc`. */
  avatarSrc: string | undefined;
  /** The `avatar` option. */
  avatar: unknown;
  /** The `result`, or empty. */
  result: string;
  /** The `model`, or empty. */
  model: string;
  /** The `progress`, when passed. */
  progress: string | undefined;
  /** The `attention`, or empty. */
  attention: string;
  /** The `href`, when it's safe to link to. */
  href: string | undefined;
  /** Whether `onOpen` is set. */
  canOpen: boolean;
  /** Whether `onCancel` is set. */
  canCancel: boolean;
  /** Whether a promise `onCancel` returned is still pending. */
  pending: boolean;
  /** The `agentConfirm` option. */
  agentConfirm: boolean;
};

export type SubagentApi = StepApi & {
  /** Calls `onCancel`. Offered only while it's set, the subagent hasn't finished, and no cancel is pending. */
  readonly cancel: (() => void) | undefined;
  /** Moves focus to the trigger when Stop leaves while focused. Called by the cancel slot. */
  cancelRecovery: ReturnType<typeof createFocusRecovery>;
  /** Starts announcing what needs attention after the first frame. Called by the root slot. */
  bindRoot: () => () => void;
  /** Calls `onOpen`, as Open does. Called by the link and open slots. */
  open: (event?: Event) => void;
};

type Slot<Public extends object = Record<never, never>> = SlotDefinition<
  SubagentState,
  SubagentApi,
  BaseSlotProps,
  Public
>;

type SubagentSlots = {
  root: Slot;
  trigger: Slot;
  avatar: Slot<{ name: string; src: string | undefined; avatar: unknown }>;
  icon: Slot;
  title: Slot<{ title: string }>;
  meta: Slot<{ label: string }>;
  link: Slot;
  open: Slot;
  progress: Slot<{ progress: string }>;
  content: Slot;
  children: Slot;
  cancel: Slot<{ pending: boolean }>;
  result: Slot<{ result: string }>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type SubagentPrimitive = ReturnType<
  typeof definePrimitive<SubagentOptions, SubagentState, SubagentApi, SubagentSlots>
>;

const STATUS_LABELS: Record<StepStatus, string> = {
  pending: "Waiting",
  running: "Working",
  "awaiting-input": "Needs input",
  complete: "Done",
  error: "Failed",
  cancelled: WORDS.stopped,
};

/** The meta's words: what needs attention, else the status, then the model: "Working · GPT-5". */
export const subagentMeta = (
  state: Pick<SubagentState, "status" | "durationSeconds" | "attention" | "model">,
) =>
  [state.attention || subagentStatus(state.status, state.durationSeconds), state.model]
    .filter(Boolean)
    .join(" · ");

/** The status in words, with the time it took once complete: "Working", "Done in 12 s". */
export const subagentStatus = (status: StepStatus, durationSeconds?: number): string => {
  const duration = status === "complete" ? stepDuration(durationSeconds) : "";
  // A web `status` attribute can hold any string.
  return duration ? `Done in ${duration}` : (STATUS_LABELS[status] ?? STATUS_LABELS.pending);
};

const ACTIVE = new Set<StepStatus>(["pending", "running", "awaiting-input"]);

const base = stepBase<SubagentState, SubagentApi, SubagentOptions>({
  kind: "subagent",
  // Matches Stop and the meta's "Stopped".
  announcement: (status, title) =>
    status === "cancelled" ? `${title} stopped` : stepAnnouncement(status, title),
  label: (options) => options.label ?? (options.agentName || "Subagent"),
});

const presentation = (options: SubagentOptions) => ({
  title: options.label ?? (options.agentName || "Subagent"),
  agentName: options.agentName ?? "",
  avatarSrc: options.avatarSrc || undefined,
  avatar: options.avatar ?? undefined,
  result: options.result ?? "",
  model: options.model ?? "",
  progress: options.progress,
  attention: options.attention ?? "",
  href: (options.href && sanitizeUrl(options.href)) || undefined,
  canOpen: options.onOpen !== undefined,
  canCancel: options.onCancel !== undefined,
  agentConfirm: options.agentConfirm ?? true,
});

const cancellable = (state: SubagentState) => state.canCancel && ACTIVE.has(state.status);

export const subagentPrimitive: SubagentPrimitive = definePrimitive<
  SubagentOptions,
  SubagentState,
  SubagentApi,
  SubagentSlots
>({
  name: "kind-subagent",
  ...base,
  options: {
    ...base.options,
    agentName: "string",
    avatarSrc: "string",
    avatar: "value",
    result: "string",
    model: "string",
    progress: "string",
    attention: "string",
    href: "string",
    onOpen: "action",
    onCancel: "action",
    agentConfirm: "boolean",
  },
  state: (options) => ({ ...base.state(options), ...presentation(options), pending: false }),
  sync: (options) => ({ ...base.sync(options), ...presentation(options) }),
  api: (context) => {
    const { store } = context;
    const pendingCancel = createPendingAction(context, { state: "pending" });
    const cancel = () => {
      const { onCancel } = context.options();
      if (onCancel) pendingCancel.run(onCancel);
    };
    // Web hosts set `attention` once the element exists, so a change before the first frame isn't news.
    let shown = false;
    let attention = store.get().attention;
    context.onOptions((options) => {
      const next = options.attention ?? "";
      if (next === attention) return;
      attention = next;
      if (next && shown)
        announce(`${presentation(options).title} needs attention: ${next}`, { priority: "polite" });
    });
    return {
      ...base.api(context),
      bindRoot: () => {
        const frame = requestAnimationFrame(() => {
          shown = true;
        });
        return () => cancelAnimationFrame(frame);
      },
      open: (event) => {
        context.options().onOpen?.({ source: actionSource(event, "open-press"), ...(event && { event }) });
      },
      cancelRecovery: createFocusRecovery({ fallback: () => context.element("trigger") }),
      get cancel() {
        const state = store.get();
        return cancellable(state) && !state.pending ? cancel : undefined;
      },
    };
  },
  slots: (slot) => {
    const { root, icon, title, meta, ...slots } = base.slots(slot);
    return {
      ...slots,
      root: slot({
        ...root,
        attrs: (state, part) => ({
          ...root.attrs?.(state, part),
          "aria-busy": state.pending ? "true" : undefined,
          // UI SDK marks a whole component, so every subagent action asks the person while it's on.
          "data-agent-confirm": state.agentConfirm ? "Stops the subagent for you" : undefined,
          "data-attention": state.attention ? "" : undefined,
        }),
        bind: (el, part) => {
          const release = root.bind?.(el, part);
          const unbind = part.api.bindRoot();
          return () => {
            release?.();
            unbind();
          };
        },
      }),
      icon: slot({
        ...icon,
        attrs: (state, part) => ({
          ...icon.attrs?.(state, part),
          "data-status": state.attention ? "awaiting-input" : state.status,
        }),
      }),
      avatar: slot<BaseSlotProps, { name: string; src: string | undefined; avatar: unknown }>({
        present: (state) => state.avatarSrc !== undefined || state.avatar !== undefined,
        state: (state) => ({ name: state.agentName, src: state.avatarSrc, avatar: state.avatar }),
        // The title beside it names the subagent.
        attrs: () => ({ "aria-hidden": "true", "data-step-part": "avatar" }),
      }),
      title: slot<BaseSlotProps, { title: string }>({ ...title, state: (state) => ({ title: state.title }) }),
      meta: slot<BaseSlotProps, { label: string }>({
        ...meta,
        state: (state) => ({ label: subagentMeta(state) }),
      }),
      // After the header, so it opens the subagent's own view without toggling the content.
      link: slot({
        present: (state) => state.href !== undefined,
        on: { click: (event, { api }) => api.open(event) },
        attrs: (state) => ({
          href: state.href,
          "aria-label": `Open ${state.title}`,
          "data-step-part": "open",
          "data-kind-button": "ghost",
          "data-kind-size": "sm",
        }),
      }),
      open: slot({
        role: "button",
        focus: "native",
        present: (state) => state.canOpen && state.href === undefined,
        press: ({ api }, event) => api.open(event),
        attrs: (state) => ({
          type: "button",
          "aria-label": `Open ${state.title}`,
          "data-step-part": "open",
          "data-kind-button": "ghost",
          "data-kind-size": "sm",
        }),
      }),
      progress: slot<BaseSlotProps, { progress: string }>({
        present: (state) => state.progress !== undefined && ACTIVE.has(state.status),
        state: (state) => ({ progress: state.progress ?? "" }),
        attrs: () => ({ "data-step-part": "progress" }),
      }),
      cancel: slot<BaseSlotProps, { pending: boolean }>({
        role: "button",
        focus: "native",
        present: cancellable,
        press: ({ api }) => api.cancel?.(),
        state: (state) => ({ pending: state.pending }),
        attrs: (state) => ({
          type: "button",
          "data-kind-button": "secondary",
          "aria-disabled": state.pending ? "true" : undefined,
          "data-step-part": "cancel",
          "data-pending": state.pending ? "" : undefined,
        }),
        bind: (el, part) => part.api.cancelRecovery.bind(el, part),
      }),
      result: slot<BaseSlotProps, { result: string }>({
        present: (state) => state.status === "complete",
        state: (state) => ({ result: state.result }),
        attrs: (state) => ({ "data-step-part": "result", "data-motion": state.motion }),
      }),
    };
  },
  agent: { actions: ["expand", "collapse", "cancel"] },
});
