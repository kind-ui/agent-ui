import {
  type ActionDetails,
  announce,
  type ChangeDetails,
  createChange,
  createFocusRecovery,
  type SlotDefinition,
} from "@ui-sdk/core";
import {
  type AlertDialogController,
  type AlertDialogOpenChangeReason,
  createAlertDialogController,
} from "@ui-sdk/core/alert-dialog";
import { createRadioGroupController, type RadioGroupController } from "@ui-sdk/core/radio";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { actionSource } from "../action-source.js";
import { type FollowController, followBinding } from "../conversation/follow.js";
import { definePrimitive } from "../define-primitive.js";
import { memo } from "../memo.js";
import { type LabelOptions, translatorFor } from "../messages.js";
import { enter, type MotionMode } from "../motion/index.js";
import { createPendingAction } from "../pending.js";
import { textTargetNearby } from "../text-target.js";
import { CHECKPOINT_MESSAGES, type CheckpointMessages } from "./messages.js";
import {
  type CheckpointChanges,
  type CheckpointScope,
  checkpointLoss,
  checkpointNote,
  checkpointOutcome,
  checkpointOutcomeMeta,
  SCOPE_LABELS,
  SCOPES,
} from "./text.js";

/** `onRestore`'s details: who confirmed, and what to restore. */
export type CheckpointRestoreDetails = ActionDetails & { scope: CheckpointScope };

/** A host-defined restore choice. IDs are unique within a checkpoint. */
export type CheckpointRestoreChoice = {
  id: string;
  label: string;
  description?: string;
};

type CheckpointBaseOptions = LabelOptions<CheckpointMessages> & {
  /**
   * Names the checkpoint, like "Checkpoint 3". Shown before the description only when set; the row's accessible
   * name is "Checkpoint" without it, described by the `description`.
   */
  label?: string;
  /**
   * What the checkpoint was taken before, like "Before “Switch to the session table”, 4 min ago.". The dialog repeats
   * it under its title.
   */
  description?: string;
  /** Pins the host's viewport after a successful conversation or combined restore. */
  followController?: FollowController;
  /** Shows a reason beside Restore and disables it while the reason is set. */
  disabledReason?: string;
  /**
   * What a restore can bring back. With more than one, the dialog asks which, in this order.
   * @default ["both"]
   */
  scopes?: CheckpointScope[];
  /**
   * The scope chosen when the dialog first opens. One `scopes` doesn't hold reads as the first of them.
   * @default the first of `scopes`
   */
  defaultScope?: CheckpointScope;
  /**
   * Scopes this checkpoint offers but can't restore, each with why, like `{ both: "The code snapshot expired." }`.
   * The dialog shows them disabled with their reason and never chooses one.
   */
  unavailableScopes?: Partial<Record<CheckpointScope, string>>;
  /** What restoring the code undoes, for the dialog's loss sentence and the outcome: `{ files, additions, deletions }`. */
  changes?: CheckpointChanges;
  /** How many messages came after the checkpoint, which restoring the conversation removes. */
  laterMessages?: number;
  /** How many later messages changed code that can't be restored. The dialog says so while the restore brings code back. */
  unrestorableMessages?: number;
  /**
   * The text of the message the checkpoint sits before, given back to the nearest Composer (the one around the
   * checkpoint, else beside it) once a restore that removes the conversation resolves, so the person can edit and send
   * it again, as Message's Withdraw does.
   */
  restoreText?: string;
  /** Shows Compare in the dialog, which calls it, so the host can show what the restore would undo. */
  onCompare?: ((details: ActionDetails) => unknown) | undefined;
  /**
   * Lets the host manage a restore without returning a promise. Pass `false` before confirmation, `true` while
   * restoring, then `restored` on success or `false` to let the person retry.
   */
  restoring?: boolean;
  /**
   * Whether the host restored the checkpoint. Shows "Restored" in place of Restore, and closes the dialog.
   * @default false
   */
  restored?: boolean;
  /** @default "Restore to this point?" */
  confirmTitle?: string;
  /**
   * Replaces the dialog's loss sentence, which otherwise follows the chosen scope: "Undoes changes to 3 files
   * (+12 −40) and removes 4 later messages.", or "Changes after it will be discarded." without `changes` and
   * `laterMessages`.
   */
  confirmDescription?: string;
  /** Whether the dialog is open. Passing it controls it: change it in `onOpenChange`. */
  open?: boolean;
  /**
   * Whether the dialog is open at first, when `open` isn't passed.
   * @default false
   */
  defaultOpen?: boolean;
  /** Called when the dialog opens or closes, with what caused it. */
  onOpenChange?: (open: boolean, details: ChangeDetails<AlertDialogOpenChangeReason>) => void;
  /**
   * Whether an agent needs a person to approve `restore` and every action on the checkpoint. Either way, an agent
   * pressing the dialog's Restore needs a person.
   * @default true
   */
  agentConfirm?: boolean;
  /**
   * How the dialog opens and closes, and how "Restored" fades in. `"auto"` follows `prefers-reduced-motion`.
   * @default "auto"
   */
  motion?: MotionMode;
};

/** Checkpoint options for the built-in restore scopes. */
export type CheckpointOptions = CheckpointBaseOptions & {
  restoreChoices?: undefined;
  /** Called on confirmation. Return a promise to keep the dialog open until it settles. */
  onRestore?: ((details: CheckpointRestoreDetails) => unknown) | undefined;
};

/** Checkpoint options for host-defined restore choices. */
export type CheckpointChoiceOptions = CheckpointBaseOptions & {
  /** Choices in display order, in place of `scopes`. The first choice starts selected. */
  restoreChoices: readonly CheckpointRestoreChoice[];
  /** Called on confirmation with the chosen ID. Return a promise to keep the dialog open until it settles. */
  onRestore?: ((choiceId: string) => unknown) | undefined;
};

/** Either restore mode accepted by the Checkpoint primitive. */
export type CheckpointConfiguration = CheckpointOptions | CheckpointChoiceOptions;

type RestoreOption = {
  value: string;
  label: string;
  disabled: boolean;
  reason: string;
  description?: string;
};

export type CheckpointState = {
  /** The `label`, else "Checkpoint": the row's accessible name. */
  label: string;
  /** Whether the host passed a `label`, which the row then shows. */
  showsLabel: boolean;
  /** The `description`. */
  description: string | undefined;
  /** Whether `onRestore` is set. */
  canRestore: boolean;
  /** Why Restore is unavailable, if the host supplied a reason. */
  disabledReason: string;
  /** The `restored` option. */
  restored: boolean;
  /** The `confirmTitle`, else "Restore to this point?". */
  confirmTitle: string;
  /** The `scopes` the host offers, else `["both"]`. */
  scopes: readonly CheckpointScope[];
  /** The `unavailableScopes`, kept to the offered scopes with a reason. */
  unavailable: Readonly<Partial<Record<CheckpointScope, string>>>;
  /** The scope the dialog has chosen. */
  scope: CheckpointScope;
  /** The custom choices and the selected one, when the host supplies them. */
  choices: readonly CheckpointRestoreChoice[] | undefined;
  choiceId: string | null;
  /** Whether `onCompare` is set. */
  canCompare: boolean;
  /** The `confirmDescription`, else what restoring `scope` loses. */
  confirmDescription: string;
  /** "Code from 2 messages can't be restored.", or empty. */
  note: string;
  /** "Restored code and conversation", or "Restored" while the host passes no `scopes`. */
  outcome: string;
  /** What the restore brought back, "3 files, 4 messages", or empty. */
  outcomeMeta: string;
  /** Whether the dialog is open. */
  open: boolean;
  /** Whether the dialog is waiting for the restore or the host. */
  pending: boolean;
  /** @internal Whether a call to `onRestore` is still pending. */
  restorePending: boolean;
  /** Whether the last restore failed, until Restore is pressed again or the dialog opens again. */
  failed: boolean;
  /** The `agentConfirm` option. */
  agentConfirm: boolean;
  /** The `motion` option. */
  motion: MotionMode;
};

export type CheckpointDialogState = {
  /** Pass it to the Alert Dialog as its `controller`. */
  controller: AlertDialogController;
  /** Pass it to the Alert Dialog trigger as `disabled`. */
  disabled: boolean;
  /** Pass it to the trigger as `aria-description`. */
  disabledReason: string;
  /** Pass it to the Alert Dialog. False while a restore is pending, so Escape waits for it. */
  dismissible: boolean;
  /** Pass it to the Alert Dialog content as `aria-busy`: true while a restore is pending. */
  busy: boolean;
  /** Pass it to the Alert Dialog content: Cancel's selector, the least destructive answer. */
  initialFocus: string;
  /** The `confirmTitle`. */
  title: string;
  /** The checkpoint's `description`, which the dialog repeats under its title. */
  point: string;
  /** The loss sentence, the dialog's description: the `confirmDescription`, else what restoring the scope loses. */
  description: string;
  /** "Code from 2 messages can't be restored.", or empty. Part of the description. */
  note: string;
};

export type CheckpointScopeState = {
  /** Pass it to the Radio group as its `controller`. */
  controller: RadioGroupController<string>;
  /** Pass it to the Radio group: the scope when it mounts. */
  defaultValue: string;
  /** Keeps the selection in place while a restore is pending. */
  readOnly: boolean;
  /** The radios, in order. */
  options: readonly RestoreOption[];
  /** "Restore", the Radio group's name and its visible label. */
  label: string;
};

export type CheckpointApi = {
  /**
   * Opens the dialog, as pressing Restore does. Offered only while Restore is enabled and the dialog is closed.
   * Only the dialog's Restore calls `onRestore`.
   */
  readonly restore: (() => void) | undefined;
  /** Whether the dialog is open. */
  isOpen: () => boolean;
  /** Opens or closes the dialog. Returns whether the change was accepted. */
  setOpen: (open: boolean) => boolean;
  /** Chooses a built-in scope or custom choice ID while the dialog is open and allows a choice. */
  readonly setScope: ((scope: string) => boolean) | undefined;
  /** Calls `onCompare`. Offered only while the dialog is open and `onCompare` is set. */
  readonly compare: (() => void) | undefined;
  /** The scopes the host offers, in order. */
  getScopes: () => readonly CheckpointScope[];
  /** @internal The choices offered to agents. */
  getRestoreItems: () => readonly { value: string; label: string }[];
  /** Reads the scope the Radio group chose, as its `change` bubbles. Called by the scope slot. */
  readScope: () => void;
  /** Calls `onCompare`. Called by the compare slot. */
  pressCompare: (event?: Event) => void;
  /** Hands the Radio group its props. Called by the scope slot. */
  scopeState: (state: CheckpointState) => CheckpointScopeState;
  /** Calls `onRestore` while the dialog is open. Called by the confirm slot. */
  confirm: (event?: Event) => void;
  /** Closes the dialog unless a restore is pending. Called by the cancel slot. */
  cancel: (event?: Event) => void;
  /** Follows the dialog the Alert Dialog trigger opened. Called as the trigger's click bubbles to the restore slot. */
  follow: (event: Event) => void;
  /** Opens the dialog when it's in the page and `open`. Called by the restore slot, which holds it. */
  bindDialog: () => () => void;
  /** Hands the Alert Dialog its props. Called by the restore slot. */
  dialogState: (state: CheckpointState) => CheckpointDialogState;
  /** Moves focus to "Restored" when Restore leaves while focused. Called by the restore slot. */
  recovery: ReturnType<typeof createFocusRecovery>;
  /** Fades "Restored" in when the host restores the checkpoint, after the first frame. Called by the restored slot. */
  enterRestored: (el: HTMLElement) => void;
  /** Opens a dialog that starts open, and starts announcing, after the first frame. Called by the root slot. */
  bindRoot: () => () => void;
};

type Slot<Public extends object = Record<never, never>> = SlotDefinition<
  CheckpointState,
  CheckpointApi,
  BaseSlotProps,
  Public
>;

type CheckpointSlots = {
  root: Slot;
  label: Slot<{ label: string }>;
  description: Slot<{ description: string }>;
  line: Slot;
  "disabled-reason": Slot<{ text: string }>;
  restore: Slot<CheckpointDialogState>;
  restored: Slot<{ outcome: string; meta: string }>;
  scope: Slot<CheckpointScopeState>;
  compare: Slot;
  error: Slot;
  cancel: Slot;
  confirm: Slot<{ pending: boolean }>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type CheckpointPrimitive = ReturnType<
  typeof definePrimitive<CheckpointConfiguration, CheckpointState, CheckpointApi, CheckpointSlots>
>;

// One array per list of scopes, so a host's new array with the same scopes changes no state.
const scopeLists = new Map<string, readonly CheckpointScope[]>();
const scopeList = (scopes: CheckpointScope[] | undefined): readonly CheckpointScope[] => {
  const known = (scopes ?? []).filter(
    (scope, index, all) => SCOPES.includes(scope) && all.indexOf(scope) === index,
  );
  if (known.length === 0) known.push("both");
  const key = known.join(" ");
  let list = scopeLists.get(key);
  if (!list) {
    list = Object.freeze(known);
    scopeLists.set(key, list);
  }
  return list;
};

const restoreChoicesOf = (choices: CheckpointConfiguration["restoreChoices"]) => {
  const seen = new Set<string>();
  return choices?.filter(({ id }) => {
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

const count = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : undefined;

const changesOf = (changes: CheckpointChanges | undefined): CheckpointChanges | undefined =>
  changes && {
    files: count(changes.files) ?? 0,
    additions: count(changes.additions) ?? 0,
    deletions: count(changes.deletions) ?? 0,
  };

// The words that follow the scope, recomputed whenever it or the host's numbers change.
const words = (options: CheckpointConfiguration, scope: CheckpointScope) => {
  if (options.restoreChoices)
    return {
      confirmDescription: options.confirmDescription ?? checkpointLoss("both", undefined, undefined),
      note: "",
      outcome: "Restored",
      outcomeMeta: "",
    };
  const changes = changesOf(options.changes);
  const later = count(options.laterMessages);
  return {
    confirmDescription: options.confirmDescription ?? checkpointLoss(scope, changes, later),
    note: checkpointNote(scope, count(options.unrestorableMessages)),
    outcome: checkpointOutcome(scope, options.scopes !== undefined),
    outcomeMeta: checkpointOutcomeMeta(scope, changes, later),
  };
};

// Reads `options` rather than spreading it: on Web Components, `@ui-sdk/web` fills in the callbacks on read.
// One object per set of reasons, so a host's new object with the same reasons changes no state.
const unavailableSets = new Map<string, Readonly<Partial<Record<CheckpointScope, string>>>>();
const unavailableOf = (options: CheckpointConfiguration) => {
  const scopes = scopeList(options.scopes);
  const entries = Object.entries(options.unavailableScopes ?? {}).filter(
    (entry): entry is [CheckpointScope, string] =>
      scopes.includes(entry[0] as CheckpointScope) && typeof entry[1] === "string" && entry[1] !== "",
  );
  const key = JSON.stringify(entries);
  let set = unavailableSets.get(key);
  if (!set) {
    set = Object.freeze(Object.fromEntries(entries));
    unavailableSets.set(key, set);
  }
  return set;
};

const presentation = (options: CheckpointConfiguration) => ({
  label: options.label ?? "Checkpoint",
  showsLabel: Boolean(options.label),
  description: options.description,
  canRestore: options.onRestore !== undefined,
  disabledReason:
    options.disabledReason === undefined
      ? ""
      : options.disabledReason.trim() ||
        translatorFor<CheckpointMessages>(CHECKPOINT_MESSAGES, options)("restoreUnavailable").trim() ||
        CHECKPOINT_MESSAGES.defaults.restoreUnavailable,
  canCompare: options.onCompare !== undefined,
  restored: options.restored ?? false,
  confirmTitle: options.confirmTitle ?? "Restore to this point?",
  scopes: scopeList(options.scopes),
  unavailable: unavailableOf(options),
  agentConfirm: options.agentConfirm ?? true,
  motion: options.motion ?? "auto",
});

const canChoose = (options: CheckpointConfiguration, scope: CheckpointScope) =>
  scopeList(options.scopes).includes(scope) && !Object.hasOwn(unavailableOf(options), scope);

// The default scope, else the first the host offers that can be restored, else the first it offers.
const initialScope = (options: CheckpointConfiguration): CheckpointScope => {
  const scopes = scopeList(options.scopes);
  if (options.defaultScope && canChoose(options, options.defaultScope)) return options.defaultScope;
  return scopes.find((scope) => canChoose(options, scope)) ?? scopes[0] ?? "both";
};

const canOpen = ({ canRestore, restored, disabledReason }: ReturnType<typeof presentation>) =>
  canRestore && !restored && !disabledReason;

const canConfirm = (state: CheckpointState) =>
  canOpen(state) &&
  !state.pending &&
  (state.choices ? state.choiceId !== null : !Object.hasOwn(state.unavailable, state.scope));

const pendingAttrs = (state: CheckpointState) => ({
  type: "button",
  "data-kind-button": "secondary",
  "aria-disabled": state.pending ? "true" : undefined,
});

export const checkpointPrimitive: CheckpointPrimitive = definePrimitive<
  CheckpointConfiguration,
  CheckpointState,
  CheckpointApi,
  CheckpointSlots
>({
  name: "kind-checkpoint",
  options: {
    label: "string",
    description: "string",
    onRestore: "action",
    followController: "value",
    disabledReason: "string",
    messages: "value",
    labels: "value",
    scopes: "value",
    restoreChoices: "value",
    defaultScope: "string",
    unavailableScopes: "value",
    changes: "value",
    laterMessages: "number",
    restoreText: "string",
    unrestorableMessages: "number",
    onCompare: "action",
    restoring: "boolean",
    restored: "boolean",
    confirmTitle: "string",
    confirmDescription: "string",
    open: "boolean",
    defaultOpen: "boolean",
    onOpenChange: "callback",
    agentConfirm: "boolean",
    motion: "string",
  },
  state: (options) => {
    const scope = initialScope(options);
    const view = presentation(options);
    const choices = restoreChoicesOf(options.restoreChoices);
    return {
      ...view,
      ...words(options, scope),
      scope,
      choices,
      choiceId: choices?.[0]?.id ?? null,
      open: !view.disabledReason && (options.open ?? options.defaultOpen ?? false),
      pending: !view.restored && Boolean(options.restoring),
      restorePending: false,
      failed: false,
    };
  },
  sync: (options) => {
    const view = presentation(options);
    const open = view.disabledReason ? false : options.open;
    return { ...view, ...(open === undefined ? {} : { open }) };
  },
  controlled: ["open", "scope", "choiceId"],
  api: (context) => {
    const { store } = context;
    const change = createChange(context);
    const pending = createPendingAction(context, { state: "restorePending" });
    const controller = createAlertDialogController();
    const scopes = createRadioGroupController<string>();
    const setOpen = (open: boolean) =>
      (open ? canOpen(store.get()) : !store.get().pending) && change("open", open, { reason: "imperative" });
    let mounting = true;
    let destroyed = false;
    let dialogBound = false;
    let watching = false;
    context.onDestroy(() => {
      destroyed = true;
    });

    // `open` resolves on the dialog's next close, whatever causes it, so every close reaches `open` state.
    const watch = () => {
      watching = true;
      store.set({ failed: false });
      // Undefined until an Alert Dialog attaches the controller.
      const closed = controller.open() as ReturnType<typeof controller.open> | undefined;
      if (!closed) {
        watching = false;
        return;
      }
      void closed.then(({ reason, source }) => {
        watching = false;
        if (destroyed) return;
        if (store.get().open)
          change("open", false, reason === "unmount" ? { reason: "imperative" } : { reason, source });
        sync();
      });
    };
    // On web the dialog stays mounted even when Restore is hidden.
    const sync = () => {
      if (mounting) return;
      const state = store.get();
      if (!canOpen(state)) {
        if (controller.isOpen()) controller.close();
        if (state.open) change("open", false, { reason: "imperative" });
      } else if (!dialogBound) return;
      else if (state.open && !watching) watch();
      else if (!state.open && controller.isOpen()) controller.close();
    };
    store.subscribe(sync);

    const syncRadios = (value: string | null) => {
      const current = scopes.getValue();
      if (current !== undefined && current !== value) scopes.setValue(value);
    };
    const choose = (value: string) => {
      const state = store.get();
      const options = context.options();
      if (!state.pending) {
        if (state.choices) {
          if (state.choices.some(({ id }) => id === value)) {
            store.set({ choiceId: value });
            syncRadios(value);
            return true;
          }
        } else if (
          SCOPES.includes(value as CheckpointScope) &&
          canChoose(options, value as CheckpointScope)
        ) {
          const scope = value as CheckpointScope;
          store.set({ scope, ...words(options, scope) });
          syncRadios(scope);
          return true;
        }
      }
      syncRadios(state.choices ? state.choiceId : state.scope);
      return false;
    };

    // Compared with the last options rather than the store: a framework that hands its props over through
    // `follow` (Svelte) shows the new value in `store.get()` before `onOptions` runs.
    let wasRestored = store.get().restored;
    let wasRestoring = context.options().restoring;
    let waitsForHost = false;
    let finishOnRestored: (() => void) | undefined;
    let previousChoices = context.options().restoreChoices;
    context.onOptions((options) => {
      const restored = options.restored ?? false;
      if (restored && !wasRestored) {
        if (!mounting) announce("Checkpoint restored", { priority: "polite" });
        const finish = finishOnRestored;
        if (finish) queueMicrotask(finish);
      }
      if (
        restored ||
        !canOpen(presentation(options)) ||
        options.open === false ||
        options.restoring === undefined ||
        (wasRestoring && !options.restoring)
      ) {
        waitsForHost = false;
        finishOnRestored = undefined;
      }
      wasRestored = restored;
      wasRestoring = options.restoring;
      const state = store.get();
      const choices =
        options.restoreChoices === previousChoices ? state.choices : restoreChoicesOf(options.restoreChoices);
      previousChoices = options.restoreChoices;
      const choiceId = choices?.some(({ id }) => id === state.choiceId)
        ? state.choiceId
        : (choices?.[0]?.id ?? null);
      const scope = canChoose(options, state.scope) ? state.scope : initialScope(options);
      store.set({
        choices,
        choiceId,
        scope,
        ...words(options, scope),
        pending: !restored && (Boolean(options.restoring) || state.restorePending || waitsForHost),
      });
      syncRadios(choices ? choiceId : scope);
      if (scopes.getValue() !== (choices ? choiceId : scope) && !store.get().pending) {
        // The group applies its read-only prop after the primitive's option listeners run.
        queueMicrotask(() => {
          const latest = store.get();
          if (!destroyed && !latest.pending) syncRadios(latest.choices ? latest.choiceId : latest.scope);
        });
      }
    });

    const dialogState = memo(
      (
        dismissible: boolean,
        disabled: boolean,
        disabledReason: string,
        title: string,
        point: string,
        description: string,
        note: string,
      ): CheckpointDialogState => ({
        controller,
        dismissible,
        disabled,
        disabledReason,
        busy: !dismissible,
        initialFocus: '[data-slot="kind-checkpoint-cancel"]',
        title,
        point,
        description,
        note,
      }),
    );
    const restoreOptions = memo(
      (
        list: readonly CheckpointScope[],
        unavailable: CheckpointState["unavailable"],
        choices: CheckpointState["choices"],
      ): readonly RestoreOption[] =>
        choices
          ? choices.map(({ id, label, description }) => ({
              value: id,
              label,
              disabled: false,
              reason: "",
              ...(description === undefined ? {} : { description }),
            }))
          : list.map((value) => ({
              value,
              label: SCOPE_LABELS[value],
              disabled: Object.hasOwn(unavailable, value),
              reason: unavailable[value] ?? "",
            })),
    );
    const scopeState = memo(
      (options: readonly RestoreOption[], value: string, readOnly: boolean): CheckpointScopeState => ({
        controller: scopes,
        defaultValue: value,
        options,
        readOnly,
        label: "Restore",
      }),
    );

    const compare = (event?: Event) => {
      const { onCompare } = context.options();
      if (onCompare && canOpen(store.get())) void onCompare({ source: actionSource(event, "compare-press") });
    };

    return {
      get restore() {
        const state = store.get();
        return canOpen(state) && !state.open ? () => void setOpen(true) : undefined;
      },
      get setScope() {
        const state = store.get();
        return state.open && !state.pending && (state.choices ?? state.scopes).length > 1
          ? choose
          : undefined;
      },
      get compare() {
        const state = store.get();
        return state.open && state.canCompare ? () => compare() : undefined;
      },
      getScopes: () => store.get().scopes,
      getRestoreItems: () => {
        const { scopes, unavailable, choices } = store.get();
        return restoreOptions(scopes, unavailable, choices).map(({ label, value }) => ({ label, value }));
      },
      readScope: () => {
        const value = scopes.getValue();
        const { choices, choiceId, scope } = store.get();
        if (value && value !== (choices ? choiceId : scope)) choose(value);
      },
      pressCompare: compare,
      scopeState: (state) =>
        scopeState(
          restoreOptions(state.scopes, state.unavailable, state.choices),
          state.choices ? (state.choiceId ?? "") : state.scope,
          state.pending,
        ),
      isOpen: () => store.get().open,
      setOpen,
      confirm: (event) => {
        const options = context.options();
        const state = store.get();
        if (!options.onRestore || !canConfirm(state) || !controller.isOpen()) return;
        const details = { source: actionSource(event, "confirm-press"), scope: state.scope };
        // Read now, while the checkpoint is in the page: the host may remove it as the restore resolves.
        const { restoreText, followController } = options;
        const binding = followController?.[followBinding];
        const followRevision = binding?.revision;
        const restoresConversation = !options.restoreChoices && details.scope !== "code";
        const insert =
          restoreText && restoresConversation ? textTargetNearby(context.element("root")) : undefined;
        const finish = () => {
          if (restoresConversation && followRevision === binding?.revision) followController?.pin();
          if (restoreText) insert?.(restoreText, details.source, "queue-edit");
        };
        const hostManaged = options.restoring !== undefined;
        waitsForHost = hostManaged;
        if (hostManaged) finishOnRestored = finish;
        let restored = false;
        void pending
          .run(
            async () => {
              if (options.restoreChoices) {
                if (state.choiceId !== null) await options.onRestore?.(state.choiceId);
              } else {
                await options.onRestore?.(details);
              }
              restored = true;
            },
            {
              start: { pending: true, failed: false },
              settle(outcome) {
                const failed = outcome === "failed";
                if (failed) {
                  waitsForHost = false;
                  finishOnRestored = undefined;
                }
                const { restored, restoring } = context.options();
                return { failed, pending: !restored && (Boolean(restoring) || waitsForHost) };
              },
            },
          )
          ?.then((outcome) => {
            if (outcome === "failed") {
              announce("Checkpoint not restored", { priority: "polite" });
              return;
            }
            if (hostManaged) return;
            // The dialog closes first: while it's open the page behind it is inert, so the composer couldn't take
            // focus. A host that removed the checkpoint as it restored ("stale") still gets the text back, but only
            // once the restore succeeded.
            if (outcome === "done") controller.close({ reason: "action", returnValue: "confirm" });
            if (restored) finish();
          });
      },
      cancel: (event) => {
        if (!store.get().pending) controller.close(event ? { reason: "close-press", event } : {});
      },
      // The trigger has opened the dialog already, so an owner who refuses the change closes it again.
      follow: (event) => {
        if (!controller.isOpen()) return;
        const state = store.get();
        if (
          !canOpen(state) ||
          (!watching && !state.open && !change("open", true, { reason: "trigger-press", event }))
        )
          controller.close();
        else if (!watching) watch();
      },
      bindDialog: () => {
        dialogBound = true;
        // `@ui-sdk/svelte` binds this part before the Alert Dialog inside it attaches the controller.
        queueMicrotask(() => dialogBound && sync());
        return () => {
          dialogBound = false;
        };
      },
      dialogState: (state) =>
        dialogState(
          !state.pending,
          !canOpen(state),
          state.disabledReason,
          state.confirmTitle,
          state.description ?? "",
          state.confirmDescription,
          state.note,
        ),
      recovery: createFocusRecovery({ fallback: () => context.element("restored") }),
      enterRestored: (el) => {
        if (!mounting) void enter(el, "fade", { motion: store.get().motion });
      },
      bindRoot: () => {
        const frame = requestAnimationFrame(() => {
          mounting = false;
          sync();
        });
        return () => cancelAnimationFrame(frame);
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
      attrs: (state, part) => ({
        "aria-label": state.label,
        "aria-describedby": state.description ? `${part.id}-description` : undefined,
        "aria-busy": state.pending ? "true" : undefined,
        "data-restored": state.restored ? "" : undefined,
        "data-motion": state.motion,
        // Spec §6 and D7: an agent's restore needs a person, then the dialog asks them again.
        "data-agent-confirm": state.agentConfirm ? "Restores the checkpoint for you" : undefined,
      }),
      bind: (_el, { api }) => api.bindRoot(),
    }),
    label: slot<BaseSlotProps, { label: string }>({
      present: (state) => state.showsLabel,
      state: (state) => ({ label: state.label }),
    }),
    description: slot<BaseSlotProps, { description: string }>({
      present: (state) => Boolean(state.description),
      state: (state) => ({ description: state.description ?? "" }),
      attrs: (_state, part) => ({ id: `${part.id}-description` }),
    }),
    line: slot({ attrs: () => ({ "aria-hidden": "true" }) }),
    "disabled-reason": slot<BaseSlotProps, { text: string }>({
      present: (state) => !state.restored && Boolean(state.disabledReason),
      state: (state) => ({ text: state.disabledReason }),
    }),
    // Wraps the Alert Dialog and hears its trigger's click bubble (spec §2, composing UI SDK).
    restore: slot<BaseSlotProps, CheckpointDialogState>({
      present: (state) => !state.restored && (state.canRestore || Boolean(state.disabledReason)),
      state: (state, { api }) => api.dialogState(state),
      on: { click: (event, { api }) => api.follow(event) },
      bind: (el, part) => {
        const unbindDialog = part.api.bindDialog();
        const unbindRecovery = part.api.recovery.bind(el, part);
        return () => {
          unbindDialog();
          unbindRecovery();
        };
      },
    }),
    // Takes Restore's place at its height. A Tab stop, so focus has somewhere to go when Restore leaves.
    restored: slot<BaseSlotProps, { outcome: string; meta: string }>({
      focus: "tab-stop",
      present: (state) => state.restored,
      state: (state) => ({ outcome: state.outcome, meta: state.outcomeMeta }),
      attrs: () => ({ tabindex: "0" }),
      bind: (el, { api }) => api.enterRestored(el),
    }),
    // Wraps the Radio group and hears its native `change` bubble (spec §2, composing UI SDK).
    scope: slot<BaseSlotProps, CheckpointScopeState>({
      present: (state) => (state.choices ? state.choices.length > 0 : state.scopes.length > 1),
      state: (state, { api }) => api.scopeState(state),
      on: { change: (_event, { api }) => api.readScope() },
    }),
    compare: slot({
      role: "button",
      focus: "native",
      present: (state) => state.canCompare,
      press: ({ api }, event) => api.pressCompare(event),
      attrs: () => ({ type: "button", "data-kind-button": "" }),
    }),
    // In the dialog's answer row, so a failure moves nothing.
    error: slot({ present: (state) => state.failed }),
    cancel: slot({
      role: "button",
      focus: "native",
      press: ({ api }, event) => api.cancel(event),
      attrs: pendingAttrs,
    }),
    confirm: slot<BaseSlotProps, { pending: boolean }>({
      role: "button",
      focus: "native",
      press: ({ api }, event) => api.confirm(event),
      state: (state) => ({ pending: state.pending }),
      attrs: (state) => ({
        ...pendingAttrs(state),
        "aria-disabled": !canConfirm(state) ? "true" : undefined,
        "data-kind-button": "danger",
        "data-pending": state.pending ? "" : undefined,
        // Whatever `agentConfirm` says, an agent pressing it needs a person. Only while open: a web part that stays in
        // the page closed would otherwise mark every step on the checkpoint.
        "data-agent-confirm": state.open
          ? "Restores the checkpoint, discarding the changes after it"
          : undefined,
      }),
    }),
  }),
  agent: {
    actions: ["restore", "setScope", "compare"],
    items: (api: CheckpointApi) => api.getRestoreItems(),
    closed: true,
  },
});
