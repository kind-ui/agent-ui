import {
  type ActionDetails,
  announce,
  type ChangeSource,
  createFocusRecovery,
  type PrimitiveContext,
  type SlotDefinition,
  sourceOf,
} from "@ui-sdk/core";
import { createInputController, type InputController } from "@ui-sdk/core/input";
import type { MenuData } from "@ui-sdk/core/menu";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import type { Approval } from "../../types/index.js";
import { actionSource } from "../action-source.js";
import { approvalKey, approvalLabel, approvalMark, isActionable, isSettled } from "../approval.js";
import { bylineText } from "../byline.js";
import { hearComposed } from "../composed-events.js";
import { countdownText, createCountdown } from "../countdown.js";
import { definePrimitive } from "../define-primitive.js";
import { cached, memo } from "../memo.js";
import { type MenuBaseApi, type MenuBaseState, type MenuPartState, menuBase } from "../menu-base.js";
import { cancel, enter, exit, type MotionMode } from "../motion/index.js";
import { createPendingAction } from "../pending.js";
import { plainText, WORDS } from "../words.js";

/** What a decision answers: the request generation it was made for, and Deny's reason. */
export interface ConfirmationDecision {
  approvalId: string;
  generation: number;
  /** The reason box's text, or what an agent passed to `deny`. Only on a denial, and only when not empty. */
  reason?: string;
  /** Set by Always allow: approve, and remember the choice. The host keeps the allow list. */
  always?: true;
  /** Always allow's `alwaysScope`, where the choice reaches, like "in this project". */
  scope?: string;
}

/** A choice a person can press. */
export type ConfirmationChoice = "approve" | "always" | "deny";

/**
 * Called with the decision. Return a promise to keep the choices disabled until it settles: a rejection makes them
 * available again. `details.source` says who decided, like `"mouse"`, `"keyboard"` or `"agent"`.
 */
export type ConfirmationCallback = (decision: ConfirmationDecision, details: ActionDetails) => unknown;

export type ConfirmationDecisionOption = {
  /** Stable, unique identifier sent back to the host. */
  id: string;
  label: string;
  /** @default "secondary" */
  variant?: "secondary" | "primary" | "danger";
  /** What choosing this option could do, available on hover and to assistive technology. */
  warning?: string;
  disabled?: boolean;
  /**
   * Asks for feedback first: a person's first press opens the reason box, and pressing the option again sends what
   * they wrote as `reason`.
   */
  reason?: boolean | undefined;
  /** Runs the choice without locking the card after it succeeds. Only the host can resolve the approval. */
  keepsOpen?: boolean;
};

export type ConfirmationOptionDecision = ConfirmationDecision & { optionId: string };

export type ConfirmationOptions = {
  /** The request, from the host. A new `generation` replaces it, and a result for the old one is ignored. */
  approval?: Approval;
  /**
   * Names the confirmation, like "Allow `search_docs`?", and shows it as its title, text in backticks as code. Inside
   * a Tool the title is hidden, since the Tool names the request.
   * @default "Approval request"
   */
  label?: string;
  /** Called when the request is approved. Shows Approve while set. */
  onApprove?: ConfirmationCallback | undefined;
  /** Called when the request is denied. Shows Deny while set. */
  onDeny?: ConfirmationCallback | undefined;
  /**
   * Called when a person approves and asks not to be asked again, with `always: true` and `alwaysScope` as `scope` in
   * the decision. Shows Always allow, between Deny and Approve, while set and `risk` isn't `"danger"`. The host keeps
   * the allow list and its revocation.
   */
  onAlwaysAllow?: ConfirmationCallback | undefined;
  /**
   * Replaces the built-in choices, in the order given. An empty list offers no choices. The outcome shows the label of
   * the option a decision's `optionId` names, so pass them for a past request too.
   */
  decisionOptions?: readonly ConfirmationDecisionOption[];
  /** Number of custom choices shown as buttons. The rest go under More options. Omit to show them all. */
  maxVisibleOptions?: number;
  /** Called when a person chooses one of `decisionOptions`. Return a promise as with `onApprove`. */
  onDecision?: ((decision: ConfirmationOptionDecision, details: ActionDetails) => unknown) | undefined;
  /**
   * Asks for the reason Deny sends, while `onDeny` is set: a person's first Deny opens a box for it above the
   * choices, and Deny then sends it. It keeps its text through a new `generation` of the same request, and empties
   * for a new `approvalId`.
   * @default false
   */
  reason?: boolean | undefined;
  /** @default "Approve" */
  approveLabel?: string | undefined;
  /** @default "Deny" */
  denyLabel?: string;
  /** @default "Always allow" */
  alwaysLabel?: string | undefined;
  /** What Always allow covers, like "search_docs", shown as code after its label and in the outcome. */
  alwaysTarget?: string | undefined;
  /**
   * Where Always allow reaches, like "in this project" or "in this session", added to its label ("Always allow
   * `search_docs` in this project") and to the outcome. Use the same words in `alwaysDetail`.
   */
  alwaysScope?: string | undefined;
  /**
   * A line under the choices while Always allow shows, saying what it covers, like "Covers `search_docs` in this
   * project.". Text in backticks shows as code.
   */
  alwaysDetail?: string | undefined;
  /** `"danger"` makes Approve a danger button and leaves out Always allow. */
  risk?: "danger" | undefined;
  /**
   * What could go wrong, shown above the choices after a warning mark, like "Changes how releases publish.". Without
   * it, the approval's `requestReason` shows there.
   */
  riskText?: string | undefined;
  /**
   * Shows the request as history: the outcome, and who decided and when from the approval's decision, never the
   * choices. For a past turn of a conversation.
   * @default false
   */
  readOnly?: boolean | undefined;
  /**
   * Shows the choices but lets no one decide, like when the run has ended or the person may not answer.
   * `disabledReason` says why.
   * @default false
   */
  disabled?: boolean | undefined;
  /** Why no one can decide, shown under the choices while `disabled`, like "Only the owner can approve". */
  disabledReason?: string | undefined;
  /** The time zone the decision's time reads in, like "Europe/Paris". Defaults to UTC, so server markup agrees. */
  timeZone?: string | undefined;
  /** Where focus goes when a choice leaves while focused, like a tool's trigger. Defaults to the outcome. */
  focusFallback?: () => HTMLElement | null | undefined;
  /**
   * How the choices and the outcome fade in when they swap. `"auto"` follows `prefers-reduced-motion`.
   * @default "auto"
   */
  motion?: MotionMode;
};

export type ConfirmationState = {
  /** The `label` without its backticks, else "Approval request". */
  label: string;
  /** The `label` the host passed, shown as the title. */
  title: string | undefined;
  /** The request's state, or `undefined` without one. */
  approvalState: Approval["state"] | undefined;
  /** The request's `approvalKey`, empty without one. */
  key: string;
  /** Whether a person can decide: the request is `requested` or `submit-failed`. */
  actionable: boolean;
  /** The recorded decision, `undefined` before there is one. */
  approved: boolean | undefined;
  /** Where the request stands, in words, code in backticks, from `approvalLabel`. */
  outcome: string | undefined;
  /** The recorded decision's reason. */
  outcomeReason: string | undefined;
  /** The outcome's status mark: `complete`, `denied`, `expired`, `cancelled` and the pending ones. */
  outcomeMark: string | undefined;
  /** Who decided and when, from the decision's `by` and `at`: "Alex · Nov 17, 2026, 10:02 AM". Empty if unknown. */
  byline: string;
  /** The decision's `at`. */
  decidedAt: string | undefined;
  /** The `readOnly` option. */
  readOnly: boolean;
  /** The `disabled` option. */
  disabled: boolean;
  /** The `disabledReason` option. */
  disabledReason: string | undefined;
  /** The approval's `expiresAt`. */
  expiresAt: string | undefined;
  /** Seconds until `expiresAt`, in whole minutes while a minute or more is left; `null` before it counts. Live. */
  deadline: number | null;
  /** Whether a promise a callback returned is still pending. */
  pending: boolean;
  /** Whether a decision was sent and the host hasn't reported on it yet, so the choices stay disabled. */
  sent: boolean;
  /** The choice that was pressed, while its decision is pending or sent. */
  pressed: ConfirmationChoice | undefined;
  /** The host-supplied choices, while `onDecision` is set. */
  decisionOptions: readonly ConfirmationDecisionOption[];
  inlineOptions: readonly ConfirmationDecisionOption[];
  overflowOptions: readonly ConfirmationDecisionOption[];
  overflowItems: MenuData;
  overflowOpen: boolean;
  /** The host option that was pressed, while its decision is pending or sent. */
  pressedOption: string | undefined;
  /** Whether `onApprove` is set. */
  canApprove: boolean;
  /** Whether `onDeny` is set. */
  canDeny: boolean;
  /** Whether Always allow shows: `onAlwaysAllow` is set and `risk` isn't `"danger"`. */
  canAlwaysAllow: boolean;
  /** Always allow's label, target and scope, code in backticks: "Always allow `search_docs` in this chat". */
  alwaysLabel: string;
  /** Always allow's name: its label as plain text. */
  alwaysName: string;
  /** The `alwaysDetail` option. */
  alwaysDetail: string | undefined;
  /** The `risk` option. */
  risk: "danger" | undefined;
  /** The `riskText` option, else the approval's `requestReason`. */
  riskText: string | undefined;
  /** The `reason` option. */
  reason: boolean;
  /** The reason box's text. */
  reasonText: string;
  /** Whether a person opened the reason box with Deny or an option that asks for one. */
  composing: boolean;
  /** The decision option whose reason box is open, `undefined` while Deny's is or none is. */
  composingOption: string | undefined;
  /** Whether the choices don't fit one row, so Always allow takes its own row above Deny and Approve. */
  stacked: boolean;
  /** Whether the reason box is collapsing after a decision was recorded. */
  reasonClosing: boolean;
  /** The `approveLabel`, else "Approve". */
  approveLabel: string;
  /** The `denyLabel`, else "Deny". */
  denyLabel: string;
  /** The `motion` option. */
  motion: MotionMode;
};

export type ConfirmationReasonState = {
  /** Pass it to the Textarea as its `controller`, so an agent's reason fills it. */
  controller: InputController;
  /** True while the request can't be decided or a decision is in flight. */
  readOnly: boolean;
  /** The box's name: "Reason for denying", or "Feedback" for a decision option that asks for it. */
  label: string;
};

export type ConfirmationApi = {
  /** Calls `onApprove`. Offered only while it's set, the request is actionable and no decision is in flight. */
  readonly approve: (() => void) | undefined;
  /** Calls `onAlwaysAllow`. Offered only while Always allow shows, the request is actionable and nothing's in flight. */
  readonly alwaysAllow: (() => void) | undefined;
  /**
   * Calls `onDeny` with `reason`, which also fills the reason box, else with the box's text. Offered only while
   * it's set, the request is actionable and no decision is in flight.
   */
  readonly deny: ((reason?: string) => void) | undefined;
  /**
   * Decides as a press does. Called by the approve, always and deny slots. With `reason`, Deny first opens the reason
   * box, and decides once it's open.
   */
  press: (choice: ConfirmationChoice, event?: Event) => void;
  /** Handles a person's press on an option, opening its reason box first when it asks for one. Not an agent action. */
  pressOption: (id: string, event?: Event) => void;
  overflowMenu: MenuBaseApi;
  choiceOptions: (state: ConfirmationState) => readonly ConfirmationDecisionOption[];
  overflowState: (state: ConfirmationState) => ConfirmationOverflowState;
  /** Closes the reason box without deciding. Called by the cancel slot. */
  cancelReason: () => void;
  /** Hands the reason box its props. Called by the reason slot. */
  reasonState: (state: ConfirmationState) => ConfirmationReasonState;
  recovery: ReturnType<typeof createFocusRecovery>;
  cancelRecovery: ReturnType<typeof createFocusRecovery>;
  /** Measures whether the choices fit one row, setting `stacked`. Called by the choices slot. */
  bindChoices: (el: HTMLElement) => () => void;
  /** Fades in the choices or the outcome when they swap, after the first frame. */
  enterSwap: (el: HTMLElement) => void;
  /** Starts counting swaps after the first frame, and the deadline. Called by the root slot. */
  bindRoot: () => () => void;
  /**
   * Takes the text the box already holds, expands it and moves focus into it when Deny opens it, and collapses it
   * when Cancel closes it or a decision is recorded. Called by the reason slot.
   */
  bindReason: (el: HTMLElement) => () => void;
};

export type ConfirmationOverflowState = {
  menu: MenuPartState;
  options: readonly ConfirmationDecisionOption[];
  disabled: boolean;
};

type Slot<Public extends object = Record<never, never>, Props = BaseSlotProps> = SlotDefinition<
  ConfirmationState,
  ConfirmationApi,
  Props,
  Public
>;

type ChoiceState = { label: string; pending: boolean };
type OptionProps = BaseSlotProps & { value?: string };
const noOptions: readonly ConfirmationDecisionOption[] = [];

type ConfirmationSlots = {
  root: Slot;
  title: Slot<{ label: string }>;
  body: Slot;
  meta: Slot<{ text: string }>;
  risk: Slot<{ text: string }>;
  "risk-icon": Slot;
  reason: Slot<ConfirmationReasonState>;
  choices: Slot<{ decisionOptions: readonly ConfirmationDecisionOption[] }>;
  option: Slot<ChoiceState, OptionProps>;
  overflow: Slot<ConfirmationOverflowState>;
  approve: Slot<ChoiceState>;
  always: Slot<ChoiceState>;
  deny: Slot<ChoiceState>;
  cancel: Slot;
  error: Slot;
  detail: Slot<{ text: string }>;
  outcome: Slot<{ label: string; reason: string | undefined }>;
  "outcome-icon": Slot;
  byline: Slot<{ text: string; at: string | undefined }>;
  note: Slot<{ text: string }>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ConfirmationPrimitive = ReturnType<
  typeof definePrimitive<ConfirmationOptions, ConfirmationState, ConfirmationApi, ConfirmationSlots>
>;

// Reads `options` rather than spreading it: on Web Components, `@ui-sdk/web` fills in the callbacks on read.
const presentation = (options: ConfirmationOptions) => {
  const { approval, alwaysTarget, alwaysScope, decisionOptions } = options;
  const builtIn = decisionOptions === undefined;
  const shown = options.onDecision ? optionGroups(options) : undefined;
  const decision = approval?.decision;
  const chosen = decision?.optionId && decisionOptions?.find((option) => option.id === decision.optionId);
  const alwaysLabel = [
    options.alwaysLabel ?? WORDS.alwaysAllow,
    alwaysTarget && `\`${alwaysTarget}\``,
    alwaysScope,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    label: options.label ? plainText(options.label) : WORDS.approvalRequest,
    title: options.label,
    approvalState: approval?.state,
    key: approval ? approvalKey(approval) : "",
    actionable: isActionable(approval),
    approved: approval?.decision?.approved,
    outcome:
      chosen && isSettled(approval?.state)
        ? chosen.label
        : approvalLabel(approval, { target: alwaysTarget, scope: alwaysScope }),
    // A host option can ask for feedback whichever way it decides.
    outcomeReason: chosen || decision?.approved === false ? decision?.reason : undefined,
    outcomeMark: approvalMark(approval),
    byline: decision ? bylineText(decision, options.timeZone) : "",
    decidedAt: decision?.at,
    readOnly: options.readOnly ?? false,
    disabled: options.disabled ?? false,
    disabledReason: options.disabledReason,
    expiresAt: approval?.expiresAt,
    canApprove: builtIn && options.onApprove !== undefined,
    canDeny: builtIn && options.onDeny !== undefined,
    canAlwaysAllow: builtIn && options.onAlwaysAllow !== undefined && options.risk !== "danger",
    decisionOptions: shown ? (decisionOptions ?? noOptions) : noOptions,
    inlineOptions: shown?.inline ?? noOptions,
    overflowOptions: shown?.extra ?? noOptions,
    overflowItems: shown?.items ?? noMenuItems,
    alwaysLabel,
    alwaysName: plainText(alwaysLabel),
    alwaysDetail: options.alwaysDetail,
    risk: options.risk === "danger" ? ("danger" as const) : undefined,
    riskText: options.riskText ?? approval?.requestReason,
    reason: options.reason ?? false,
    approveLabel: options.approveLabel ?? WORDS.approve,
    denyLabel: options.denyLabel ?? WORDS.deny,
    motion: options.motion ?? "auto",
  };
};

const isLocked = (state: ConfirmationState) => state.pending || state.sent;

/** Whether a person can decide now: the request is actionable, nothing's in flight and it isn't `disabled`. */
const isOpen = (state: ConfirmationState) => state.actionable && !isLocked(state) && !state.disabled;

const showsChoices = (state: ConfirmationState) =>
  !state.readOnly &&
  (state.canApprove || state.canDeny || state.canAlwaysAllow || state.decisionOptions.length > 0) &&
  (state.actionable || isLocked(state));

const optionFor = (state: ConfirmationState, id: string | undefined) =>
  state.decisionOptions.find((option) => option.id === id);

const noMenuItems: MenuData = [];
const groups = new WeakMap<
  readonly ConfirmationDecisionOption[],
  (count: number) => {
    inline: readonly ConfirmationDecisionOption[];
    extra: readonly ConfirmationDecisionOption[];
    items: MenuData;
  }
>();
const optionGroups = ({ decisionOptions = noOptions, maxVisibleOptions }: ConfirmationOptions) => {
  const count = Math.max(0, Math.min(decisionOptions.length, Math.floor(maxVisibleOptions ?? Infinity)));
  return cached(groups, decisionOptions, (options) =>
    memo((visible: number) => {
      const extra = options.slice(visible);
      return {
        inline: visible === options.length ? options : options.slice(0, visible),
        extra,
        items: extra.map(({ id, label, disabled }) => ({
          value: id,
          label: plainText(label),
          ...(disabled && { disabled }),
        })),
      };
    }),
  )(Number.isNaN(count) ? decisionOptions.length : count);
};

const overflowHandlers = new WeakMap<
  PrimitiveContext<ConfirmationOptions, MenuBaseState, string>,
  (id: string, event: Event | undefined, source: ChangeSource) => void
>();
const overflow = menuBase<ConfirmationOptions>({
  kind: "confirmation-overflow",
  label: "More options",
  toData: (options) => (options.onDecision ? optionGroups(options).items : noMenuItems),
  canOpen: (options) =>
    Boolean(
      options.onDecision &&
        !options.readOnly &&
        isActionable(options.approval) &&
        optionGroups(options).extra.length,
    ),
  onAction: (id, { event, source }, context) => overflowHandlers.get(context)?.(id, event, source),
});

const menuState = (state: ConfirmationState): MenuBaseState => ({
  open: state.overflowOpen,
  label: "More options",
  items: state.overflowItems,
  presentation: "auto",
  disabled: !isOpen(state),
  motion: state.motion,
});

const showsReason = (state: ConfirmationState) =>
  state.composing &&
  (state.composingOption !== undefined
    ? optionFor(state, state.composingOption) !== undefined
    : state.reason && state.canDeny) &&
  state.approvalState !== undefined &&
  !isSettled(state.approvalState);

const choiceKind = (state: ConfirmationState, choice: ConfirmationChoice) =>
  choice !== "approve" ? "secondary" : state.risk === "danger" ? "danger" : "primary";

const choiceAttrs = (state: ConfirmationState, choice: ConfirmationChoice) => ({
  type: "button",
  "data-kind-button": choiceKind(state, choice),
  "aria-disabled": isOpen(state) ? undefined : "true",
  "data-pending": state.pressed === choice ? "" : undefined,
});

/** The meta's words: "Sending decision" while a decision is in flight, else the deadline while one counts. */
export const confirmationMeta = (state: ConfirmationState): string => {
  if (isLocked(state)) return WORDS.sending;
  if (!state.actionable || !state.expiresAt || state.deadline === null) return "";
  const left = countdownText(state.deadline);
  return left ? `${WORDS.decide} ${left}` : WORDS.deadlinePassed;
};

export const confirmationPrimitive: ConfirmationPrimitive = definePrimitive<
  ConfirmationOptions,
  ConfirmationState,
  ConfirmationApi,
  ConfirmationSlots
>({
  name: "kind-confirmation",
  options: {
    approval: "value",
    label: "string",
    onApprove: "action",
    onDeny: "action",
    onAlwaysAllow: "action",
    decisionOptions: "value",
    maxVisibleOptions: "number",
    onDecision: "action",
    reason: "boolean",
    approveLabel: "string",
    denyLabel: "string",
    alwaysLabel: "string",
    alwaysTarget: "string",
    alwaysScope: "string",
    alwaysDetail: "string",
    risk: "string",
    riskText: "string",
    readOnly: "boolean",
    disabled: "boolean",
    disabledReason: "string",
    timeZone: "string",
    focusFallback: "value",
    motion: "string",
  },
  state: (options) => ({
    ...presentation(options),
    overflowOpen: false,
    deadline: null,
    pending: false,
    sent: false,
    pressed: undefined,
    pressedOption: undefined,
    reasonText: "",
    composing: false,
    composingOption: undefined,
    stacked: false,
    reasonClosing: false,
  }),
  sync: presentation,
  controlled: ["approvalState"],
  live: ["deadline"],
  api: (context) => {
    const { store } = context;
    // The agent bridge treats a top-level `open` as a popup covering the rest of the page.
    const menuPatch = (patch: Partial<MenuBaseState> | undefined) =>
      patch?.open === undefined ? undefined : { overflowOpen: patch.open };
    const overflowContext: PrimitiveContext<ConfirmationOptions, MenuBaseState, string> = {
      ...context,
      store: {
        ...store,
        get: () => menuState(store.get()),
        set: (patch) => {
          const next = menuPatch(patch);
          if (next) store.set(next);
        },
        follow: (read) => store.follow((state) => menuPatch(read(menuState(state)))),
        view: (state, read) => store.view({ ...store.get(), overflowOpen: state.open }, read),
      },
      onOptions: (listener) => context.onOptions((options) => listener(options, undefined)),
    };
    const overflowMenu = overflow.api(overflowContext);
    const pending = createPendingAction(context, { state: "pending", key: () => store.get().key });
    const deadline = createCountdown(context, {
      key: "deadline",
      at: () => (store.get().actionable ? store.get().expiresAt : undefined),
      minutes: true,
    });
    const controller = createInputController();
    let mounting = true;
    // Set by a person's Deny, so the box that press opens takes focus, and no other opening does.
    let opening = false;
    let reasonOption: string | undefined;
    let reported = {
      key: store.get().key,
      id: context.options().approval?.approvalId ?? "",
      state: store.get().approvalState,
    };

    // `store.get()` may already hold the new options here (`@ui-sdk/svelte` hands them over through `follow`), so
    // whether the box was shown is read from the last options.
    let previous = context.options();
    // Spec §4.1: the lock holds until the host reports on the request or replaces it; `submitting` keeps it.
    context.onOptions((options) => {
      const before = previous;
      previous = options;
      const { approval } = options;
      const key = approval ? approvalKey(approval) : "";
      const id = approval?.approvalId ?? "";
      const state = approval?.state;
      if (key === reported.key && state === reported.state) return;
      const replaced = key !== reported.key;
      if (replaced) overflowMenu.setOpen(false);
      if (id !== reported.id && store.get().reasonText) {
        store.set({ reasonText: "" });
        controller.setValue("");
      }
      const done = id !== reported.id || isSettled(state);
      reported = { key, id, state };
      if (replaced || state === "submit-failed" || isSettled(state)) pending.release();
      const closing =
        !mounting && isSettled(state) && showsReason({ ...store.get(), ...presentation(before) });
      store.set({
        sent: false,
        ...(!store.get().pending && { pressed: undefined, pressedOption: undefined }),
        ...(done && { composing: false, composingOption: undefined }),
        ...(closing && { reasonClosing: true }),
      });
      // From the options, since React hands the store the synced state only after this listener runs.
      const { outcome, outcomeReason } = presentation(options);
      if (mounting) return;
      if (state === "submit-failed") announce(WORDS.notSent, { priority: "polite" });
      else if (isSettled(state) && outcome)
        announce([plainText(outcome), outcomeReason].filter(Boolean).join(" "), { priority: "polite" });
    });

    const closeReason = () => {
      const state = store.get();
      if (!state.composing) return;
      store.set({
        composing: false,
        composingOption: undefined,
        reasonClosing: Boolean(showsReason(state)),
      });
    };
    const send = (
      mark: Pick<ConfirmationState, "pressed" | "pressedOption">,
      run: () => unknown,
      keepsOpen = false,
    ) => {
      const asked = reported;
      void pending
        .run(run, {
          start: mark,
          settle: (outcome) =>
            outcome === "done" && reported === asked && !keepsOpen
              ? { sent: true }
              : { pressed: undefined, pressedOption: undefined },
        })
        ?.then((outcome) => {
          if (
            keepsOpen &&
            outcome === "done" &&
            reported.key === asked.key &&
            store.get().composingOption === mark.pressedOption
          ) {
            store.set({ reasonText: "" });
            controller.setValue("");
            closeReason();
          }
        });
    };
    const decide = (choice: ConfirmationChoice, event?: Event, reason?: string) => {
      const { approval, onApprove, onDeny, onAlwaysAllow, alwaysScope, decisionOptions } = context.options();
      const callback = choice === "approve" ? onApprove : choice === "always" ? onAlwaysAllow : onDeny;
      const state = store.get();
      if (decisionOptions !== undefined || !callback || !approval || !isOpen(state)) return;
      if (choice === "always" && !state.canAlwaysAllow) return;
      const decision: ConfirmationDecision = {
        approvalId: approval.approvalId,
        generation: approval.generation,
        ...(reason && { reason }),
        ...(choice === "always" && { always: true as const, ...(alwaysScope && { scope: alwaysScope }) }),
      };
      const details = { source: actionSource(event, "decision-press") };
      send({ pressed: choice, pressedOption: undefined }, () => callback(decision, details));
    };
    const offered = (name: "canApprove" | "canDeny" | "canAlwaysAllow") => {
      const state = store.get();
      return state[name] && !state.readOnly && isOpen(state);
    };
    const deny = (reason?: string, event?: Event) => {
      if (reason !== undefined) {
        store.set({ reasonText: reason });
        controller.setValue(reason);
      }
      decide("deny", event, (reason ?? store.get().reasonText).trim());
    };
    const openReason = (id?: string) => {
      opening = true;
      reasonOption = id;
      store.set({ composing: true, composingOption: id, reasonClosing: false });
    };
    const reasonState = memo(
      (readOnly: boolean, label: string): ConfirmationReasonState => ({ controller, readOnly, label }),
    );
    const pressOption = (id: string, event?: Event, source = actionSource(event, "decision-press")) => {
      const { approval, onDecision } = context.options();
      const state = store.get();
      const option = optionFor(state, id);
      if (!approval || !onDecision || !option || option.disabled || state.readOnly || !isOpen(state)) return;
      if (source === "agent") return;
      if (option.reason && state.composingOption !== id) {
        openReason(id);
        return;
      }
      const reason = option.reason ? state.reasonText.trim() : "";
      const { approvalId, generation } = approval;
      send(
        { pressed: undefined, pressedOption: id },
        () => onDecision({ approvalId, generation, optionId: id, ...(reason && { reason }) }, { source }),
        option.keepsOpen,
      );
    };
    let reasonFrame: number | undefined;
    overflowHandlers.set(overflowContext, (id, event, source) => {
      const state = store.get();
      if (source === "agent" || !isOpen(state) || !state.overflowOptions.some((option) => option.id === id))
        return;
      if (!event || !optionFor(state, id)?.reason) return pressOption(id, event, source);
      // Let the menu return focus before opening the feedback field.
      const asked = reported;
      if (reasonFrame !== undefined) cancelAnimationFrame(reasonFrame);
      reasonFrame = requestAnimationFrame(() => {
        reasonFrame = undefined;
        const current = store.get();
        const option = current.overflowOptions.find((choice) => choice.id === id);
        if (reported === asked && isOpen(current) && !current.readOnly && option?.reason && !option.disabled)
          openReason(id);
      });
    });
    context.onDestroy(() => {
      if (reasonFrame !== undefined) cancelAnimationFrame(reasonFrame);
    });
    const composingRows = memo((option: ConfirmationDecisionOption) => [option]);
    const overflowState = memo(
      (
        menu: MenuPartState,
        options: readonly ConfirmationDecisionOption[],
        disabled: boolean,
      ): ConfirmationOverflowState => ({ menu, options, disabled }),
    );
    const recoverChoice = (id?: string) => {
      const { inlineOptions, overflowOptions } = store.get();
      const inline = inlineOptions.find((option) => option.id === id && !option.disabled);
      const more = overflowOptions.length
        ? context.element("overflow")?.querySelector<HTMLElement>("[data-slot=menu-trigger]")
        : undefined;
      if (inline) return context.element("option", inline.id);
      if (more && id !== undefined && overflowOptions.some((option) => option.id === id)) return more;
      const first = inlineOptions.find((option) => !option.disabled);
      return context.element("deny") ?? (first && context.element("option", first.id)) ?? more;
    };
    const recover = (id?: string) =>
      (showsChoices(store.get()) ? recoverChoice(id) : undefined) ??
      context.options().focusFallback?.() ??
      context.element("outcome");

    return {
      overflowMenu,
      overflowState: (state) =>
        overflowState(overflowMenu.partState.menu(menuState(state)), state.overflowOptions, !isOpen(state)),
      choiceOptions: (state) => {
        const option = optionFor(state, state.composingOption);
        return option ? composingRows(option) : state.inlineOptions;
      },
      get approve() {
        return offered("canApprove") ? () => decide("approve") : undefined;
      },
      get alwaysAllow() {
        return offered("canAlwaysAllow") ? () => decide("always") : undefined;
      },
      get deny() {
        return offered("canDeny") ? (reason?: string) => deny(reason) : undefined;
      },
      press: (choice, event) => {
        if (choice !== "deny") return decide(choice, event);
        // A person writes the reason; an agent's press decides at once, as its `deny` does.
        const person = actionSource(event, "decision-press") !== "agent";
        if (person && store.get().reason && !store.get().composing && offered("canDeny")) return openReason();
        deny(undefined, event);
      },
      pressOption,
      cancelReason: () => {
        if (!isLocked(store.get())) closeReason();
      },
      reasonState: (state) =>
        reasonState(!isOpen(state), state.composingOption === undefined ? WORDS.denyReason : "Feedback"),
      recovery: createFocusRecovery({ fallback: ({ key }) => recover(key) }),
      cancelRecovery: createFocusRecovery({
        fallback: () => recoverChoice(reasonOption),
      }),
      bindChoices: (el) => {
        // The buttons' own widths and the gaps between them, against the row: a stacked row reads the same widths,
        // so stacking never undoes itself.
        const buttons = () => [...el.querySelectorAll<HTMLElement>("[data-kind-button]")];
        const measure = () => {
          const shown = buttons().filter((button) => button.offsetWidth > 0);
          const gap = Number.parseFloat(getComputedStyle(el).columnGap) || 0;
          const needed =
            shown.reduce((sum, button) => sum + button.offsetWidth, 0) + gap * (shown.length - 1);
          const stacked = !store.get().decisionOptions.length && shown.length > 2 && needed > el.clientWidth;
          if (stacked !== store.get().stacked) store.set({ stacked });
        };
        const observer = new ResizeObserver(measure);
        let watched: HTMLElement[] | undefined;
        let bound = true;
        // Watches the buttons shown now, again only when they change, so a deadline tick reads no layout.
        const observe = () => {
          const shown = buttons();
          if (!bound || (shown.length === watched?.length && shown.every((b, i) => b === watched?.[i])))
            return;
          watched = shown;
          observer.disconnect();
          observer.observe(el);
          for (const button of shown) observer.observe(button);
        };
        observe();
        const unsubscribe = store.subscribe(() => queueMicrotask(observe));
        return () => {
          bound = false;
          unsubscribe();
          observer.disconnect();
        };
      },
      enterSwap: (el) => {
        if (!mounting) void enter(el, "fade", { motion: store.get().motion });
      },
      bindRoot: () => {
        // Starts UI SDK's input tracking, which `actionSource` reads, so a first decision by key or pointer reports
        // its source rather than "virtual". In `bind`, since a server creates the api too.
        sourceOf();
        const frame = requestAnimationFrame(() => {
          mounting = false;
        });
        const stop = deadline.bind();
        return () => {
          cancelAnimationFrame(frame);
          stop();
        };
      },
      bindReason: (el) => {
        // A web element put back in the page gets a new instance, while its textarea keeps the text.
        const text = el.querySelector("textarea")?.value;
        if (text && text !== store.get().reasonText) store.set({ reasonText: text });
        // React mounts the box once it's open; a web box is in the page already, and shows once UI SDK drops its
        // `hidden` after this store change.
        const expand = () => {
          if (!opening || el.hidden) return;
          opening = false;
          void enter(el, "expand", { motion: store.get().motion });
          // `@ui-sdk/svelte` binds this part before the Textarea inside it attaches to the controller.
          queueMicrotask(() => controller.focus());
        };
        const collapse = () => {
          if (!store.get().reasonClosing) return;
          exit(el, "expand", { motion: store.get().motion }).then(
            () => store.set({ reasonClosing: false }),
            () => {},
          );
        };
        expand();
        // `@ui-sdk/solid` takes the new options before `onOptions` runs, so the box leaves the page as its approval
        // is recorded and binds again once `reasonClosing` brings it back.
        collapse();
        const unsubscribe = store.subscribe(() => {
          collapse();
          queueMicrotask(expand);
        });
        return () => {
          unsubscribe();
          cancel(el);
          if (store.get().reasonClosing) store.set({ reasonClosing: false });
        };
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
      attrs: (state) => ({
        "aria-label": state.label,
        "aria-busy": isLocked(state) ? "true" : undefined,
        "data-state": state.approvalState,
        "data-motion": state.motion,
        "data-read-only": state.readOnly ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
        // Spec §6: an agent's decision always needs a person.
        "data-agent-confirm": "Approves or denies the request for you",
      }),
      bind: (_el, { api }) => api.bindRoot(),
    }),
    // Stays through the outcome, so a transcript reads the question before what was decided.
    title: slot<BaseSlotProps, { label: string }>({
      present: (state) => state.title !== undefined,
      state: (state) => ({ label: state.title ?? "" }),
    }),
    body: slot({}),
    // Beside the title: "Sending decision", else the deadline. Reads the live `deadline`, so a tick renders it alone.
    meta: slot<BaseSlotProps, { text: string }>({
      present: (state) => confirmationMeta(state) !== "",
      state: (state) => ({ text: confirmationMeta(state) }),
    }),
    risk: slot<BaseSlotProps, { text: string }>({
      present: (state) => Boolean(state.riskText) && showsChoices(state),
      state: (state) => ({ text: state.riskText ?? "" }),
    }),
    // The warning mark carries the color; the risk's words stay ink.
    "risk-icon": slot({
      attrs: (state) => ({
        "aria-hidden": "true",
        "data-status-mark": "",
        "data-status": "warning",
        "data-motion": state.motion,
      }),
    }),
    // Opens on a person's Deny and stays through `submitting`, so the decision moves nothing; collapses on Cancel or
    // once a decision is recorded.
    reason: slot<BaseSlotProps, ConfirmationReasonState>({
      present: (state) => showsReason(state) || state.reasonClosing,
      state: (state, { api }) => api.reasonState(state),
      on: {
        input: (event, { store }) => store.set({ reasonText: (event.target as HTMLTextAreaElement).value }),
      },
      bind: (el, { api }) => api.bindReason(el),
    }),
    choices: slot<BaseSlotProps, { decisionOptions: readonly ConfirmationDecisionOption[] }>({
      present: showsChoices,
      state: (state, { api }) => ({ decisionOptions: api.choiceOptions(state) }),
      attrs: (state) => ({ "data-stacked": state.stacked ? "" : undefined }),
      bind: (el, { api }) => {
        api.enterSwap(el);
        return api.bindChoices(el);
      },
    }),
    overflow: slot<BaseSlotProps, ConfirmationOverflowState>({
      present: (state) => showsChoices(state) && !showsReason(state) && state.overflowOptions.length > 0,
      state: (state, { api }) => api.overflowState(state),
      attrs: (state) => ({
        "data-menu-part": "root",
        "data-open": state.overflowOpen ? "" : undefined,
        "data-motion": state.motion,
      }),
      bind: (el, part) => {
        const stopEvents = hearComposed(el, part.api.overflowMenu.composedEvents);
        const stopRecovery = part.api.recovery.bind(el, part);
        return () => {
          stopEvents();
          stopRecovery();
        };
      },
    }),
    option: slot<OptionProps, ChoiceState>({
      role: "button",
      focus: "native",
      props: { value: "string" },
      // While an option's reason box is open, only that option stays, and sends it.
      present: (state, { props }) =>
        showsChoices(state) &&
        (showsReason(state)
          ? state.composingOption === props.value && props.value !== undefined
          : state.inlineOptions.some(({ id }) => id === props.value)),
      press: ({ api, props }, event) => {
        if (props.value !== undefined) api.pressOption(props.value, event);
      },
      state: (state, { props }) => ({
        label: optionFor(state, props.value)?.label ?? "",
        pending: props.value !== undefined && state.pressedOption === props.value,
      }),
      attrs: (state, { props }) => {
        const option = optionFor(state, props.value);
        return {
          type: "button",
          "data-kind-button": option?.variant ?? "secondary",
          "aria-label": option ? plainText(option.label) : undefined,
          "aria-disabled": !isOpen(state) || option?.disabled ? "true" : undefined,
          "aria-description": option?.warning,
          title: option?.warning,
          "data-pending": option && state.pressedOption === option.id ? "" : undefined,
          "data-agent-hidden": "",
        };
      },
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    // Approves too, so it leaves with Approve while the reason box is open.
    always: slot<BaseSlotProps, ChoiceState>({
      role: "button",
      focus: "native",
      present: (state) => state.canAlwaysAllow && showsChoices(state) && !showsReason(state),
      press: ({ api }, event) => api.press("always", event),
      state: (state) => ({ label: state.alwaysLabel, pending: state.pressed === "always" }),
      attrs: (state) => ({
        ...choiceAttrs(state, "always"),
        "aria-label": state.alwaysName,
      }),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    approve: slot<BaseSlotProps, ChoiceState>({
      role: "button",
      focus: "native",
      present: (state) => state.canApprove && showsChoices(state) && !showsReason(state),
      press: ({ api }, event) => api.press("approve", event),
      state: (state) => ({ label: state.approveLabel, pending: state.pressed === "approve" }),
      attrs: (state) => choiceAttrs(state, "approve"),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    deny: slot<BaseSlotProps, ChoiceState>({
      role: "button",
      focus: "native",
      present: (state) =>
        state.canDeny && showsChoices(state) && !(showsReason(state) && state.composingOption !== undefined),
      press: ({ api }, event) => api.press("deny", event),
      state: (state) => ({ label: state.denyLabel, pending: state.pressed === "deny" }),
      attrs: (state) => choiceAttrs(state, "deny"),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    cancel: slot({
      role: "button",
      focus: "native",
      present: (state) => Boolean(showsReason(state)) && showsChoices(state),
      press: ({ api }) => api.cancelReason(),
      attrs: (state) => ({
        type: "button",
        "data-kind-button": "",
        "aria-disabled": isLocked(state) ? "true" : undefined,
      }),
      bind: (el, part) => part.api.cancelRecovery.bind(el, part),
    }),
    // In the choices row, so a failure moves nothing.
    error: slot({
      present: (state) => state.approvalState === "submit-failed" && showsChoices(state),
    }),
    // Under the choices while Always allow shows, so the scope is read before it's chosen.
    detail: slot<BaseSlotProps, { text: string }>({
      present: (state) =>
        Boolean(state.alwaysDetail) && state.canAlwaysAllow && showsChoices(state) && !showsReason(state),
      state: (state) => ({ text: state.alwaysDetail ?? "" }),
    }),
    // Takes the choices' place at their height. A Tab stop, so focus has somewhere to go when the choices leave.
    outcome: slot<BaseSlotProps, { label: string; reason: string | undefined }>({
      focus: "tab-stop",
      present: (state) => state.outcome !== undefined && !showsChoices(state),
      state: (state) => ({ label: state.outcome ?? "", reason: state.outcomeReason }),
      // Keeps the height of choices that stacked, so the swap moves nothing below.
      attrs: (state) => ({
        tabindex: "0",
        "data-state": state.approvalState,
        "data-stacked": state.stacked ? "" : undefined,
      }),
      bind: (el, { api }) => api.enterSwap(el),
    }),
    "outcome-icon": slot({
      attrs: (state) => ({
        "aria-hidden": "true",
        "data-status-mark": "",
        "data-status": state.outcomeMark,
        "data-motion": state.motion,
      }),
    }),
    // After the outcome's words, inside it: who decided and when.
    byline: slot<BaseSlotProps, { text: string; at: string | undefined }>({
      present: (state) => state.byline !== "" && state.outcome !== undefined && !showsChoices(state),
      state: (state) => ({ text: state.byline, at: state.decidedAt }),
    }),
    // Under the choices while no one can decide, saying why.
    note: slot<BaseSlotProps, { text: string }>({
      present: (state) => state.disabled && Boolean(state.disabledReason) && showsChoices(state),
      state: (state) => ({ text: state.disabledReason ?? "" }),
    }),
  }),
  agent: { actions: ["approve", "alwaysAllow", "deny"] },
});
