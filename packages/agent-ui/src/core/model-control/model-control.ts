import {
  type ChangeDetails,
  createChange,
  dispatch,
  type PrimitiveContext,
  type SlotDefinition,
} from "@ui-sdk/core";
import type { MenuData, MenuOpenChangeReason } from "@ui-sdk/core/menu";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { ariaKeyshortcuts } from "@ui-sdk/core/shortcuts";
import type {
  ContextWindowOption,
  EffortLevel,
  ModelOption,
  PickerAction,
  SettingsEntry,
  SettingsOption,
  SettingsValues,
} from "../../types/index.js";
import { costNoteOf, costName as defaultCostName } from "../cost.js";
import { definePrimitive } from "../define-primitive.js";
import { cached, memo } from "../memo.js";
import type { MenuTriggerState } from "../menu-base.js";
import {
  type SettingsBaseApi,
  type SettingsBaseOptions,
  type SettingsBaseSlots,
  type SettingsBaseState,
  type SettingsMenuAction,
  type SettingsMenuChangeReason,
  type SettingsMenuContentState,
  type SettingsMenuRow,
  settingsBase,
  settingsChoiceRow,
  settingsMenuRows,
} from "../settings-menu/base.js";
import { modelIcon } from "./icons.js";
import { focusOpenRow } from "./open-row.js";

/** `"item-press"`: a person chose in the menu. `"imperative"`: an `api` call, like an agent's `setModel`. */
export type ModelControlChangeReason = SettingsMenuChangeReason;

/**
 * What changed the effort: a choice, or `"model-change"` when the chosen model, `models` or `levels` changed so the
 * effort fell back to the highest level the model supports at or below it.
 */
export type ModelControlEffortChangeReason = SettingsMenuChangeReason | "model-change";

/**
 * What changed the context window: a choice, or `"model-change"` when the chosen model, `models` or `contextWindows`
 * changed so it fell back to the largest one the model supports at or below it.
 */
export type ModelControlContextWindowChangeReason = ModelControlEffortChangeReason;

/** The Model row's id, which Model Control keeps for itself: a host setting with it is left out. */
export const MODEL_CONTROL_MODEL = "model";
/** The Effort row's id, which Model Control keeps for itself: a host setting with it is left out. */
export const MODEL_CONTROL_EFFORT = "effort";
/** The Context window row's id, which Model Control keeps for itself: a host setting with it is left out. */
export const MODEL_CONTROL_CONTEXT_WINDOW = "context-window";

export type ModelControlTarget = {
  /** A model's `id`. Use each model at most once. */
  model: string;
  /** The effort this model uses, independently of the other models. */
  effort?: string;
  /** Settings for this model alone. */
  settings?: SettingsEntry<unknown>[];
  /** Values of this model's settings. */
  values?: SettingsValues;
};

export type ModelControlTriggerAttributes = {
  id?: string;
  [name: `data-${string}`]: string | number | boolean | undefined;
};

export type ModelControlOptions = SettingsBaseOptions & {
  /**
   * The models, listed in one list in the Model submenu with their icons, those marked `more` in a "More models"
   * submenu after the others. A model's `efforts` and `contextWindows` name the ones it supports; the others show
   * dimmed and are skipped.
   * @default []
   */
  models?: ModelOption<unknown>[];
  /** The chosen model's `id`. Passing it controls it: change it in `onModelChange`. */
  model?: string | null;
  /**
   * The chosen model's `id` at first, when `model` isn't passed.
   * @default null
   */
  defaultModel?: string | null;
  /** Called when a person or `setModel` chooses a model. */
  onModelChange?: (model: string, details: ChangeDetails<ModelControlChangeReason>) => void;
  /**
   * The effort levels, from least to most effort, in an Effort submenu after Model. Without any, there's no Effort
   * row; the levels the chosen model doesn't support show dimmed.
   * @default []
   */
  levels?: EffortLevel[];
  /**
   * The chosen effort level's `value`. Passing it controls it: change it in `onEffortChange`. One the chosen model
   * doesn't support reads as the highest level it supports at or below it.
   */
  effort?: string;
  /**
   * The chosen effort level's `value` at first, when `effort` isn't passed.
   * @default the middle level
   */
  defaultEffort?: string;
  /** Replaces the trigger's current effort text without adding a selectable level or changing the effort value. */
  effortDisplayLabel?: string;
  /**
   * Called when a person or `setEffort` chooses an effort level, or when the chosen model, `models` or `levels`
   * change so the effort falls back to a level the model supports (`"model-change"`). Cancelling a fallback keeps
   * `effort`, but the trigger still shows the level the model uses.
   */
  onEffortChange?: (effort: string, details: ChangeDetails<ModelControlEffortChangeReason>) => void;
  /**
   * The context windows, from smallest to largest, in a Context window submenu after Effort. Without any, there's no
   * Context window row; the ones the chosen model doesn't support show dimmed.
   * @default []
   */
  contextWindows?: ContextWindowOption[];
  /**
   * The chosen context window's `value`. Passing it controls it: change it in `onContextWindowChange`. One the chosen
   * model doesn't support reads as the largest it supports at or below it.
   */
  contextWindow?: string;
  /**
   * The chosen context window's `value` at first, when `contextWindow` isn't passed.
   * @default the first one
   */
  defaultContextWindow?: string;
  /**
   * Called when a person or `setContextWindow` chooses a context window, or when the chosen model, `models` or
   * `contextWindows` change so it falls back to one the model supports (`"model-change"`).
   */
  onContextWindowChange?: (
    contextWindow: string,
    details: ChangeDetails<ModelControlContextWindowChangeReason>,
  ) => void;
  /**
   * Items after the models, like "Manage models", shown while `onAction` is set.
   * @default []
   */
  actions?: PickerAction<unknown>[];
  /** Called with an action's `id` when a person or `run` runs it. Cancel it to keep the menu open. */
  onAction?: ((id: string, details: ChangeDetails<ModelControlChangeReason>) => void) | undefined;
  /**
   * Names the trigger, with the chosen model and effort after it ("Model, GPT-5, High effort").
   * @default "Model"
   */
  label?: string;
  /**
   * Names the Model row.
   * @default "Model"
   */
  modelLabel?: string;
  /**
   * Names the Effort row, and the effort in the trigger's name.
   * @default "Effort"
   */
  effortLabel?: string;
  /**
   * Names the Context window row.
   * @default "Context window"
   */
  contextWindowLabel?: string;
  /**
   * Names the submenu of the models marked `more`.
   * @default "More models"
   */
  moreLabel?: string;
  /**
   * Whether a model without an `icon` shows its family's mark, read from its `id`, `name` and `group`: Claude, GPT,
   * Gemini, Grok, MAI or Mistral.
   * @default true
   */
  icons?: boolean;
  /** Nonempty reasons that lock the Model, Effort or Context window rows. */
  lockedRows?: Partial<Record<"model" | "effort" | "context-window", string>>;
  /**
   * A footer line after `note` that says what model costs mean. Empty hides it.
   * @default "Cost per request, relative to the default model." while any model has a `cost`
   */
  costNote?: string;
  /**
   * What screen readers hear after a model's name for its `cost`, in place of the cost as shown.
   * @default ", 3 times the cost" for "3×", ", the same cost" for "1×", else ", " and the cost
   */
  costName?: (cost: string) => string;
  /** The submenu to open by row id (such as `"effort"`), or `null` for the main menu. Also set `open` to open the menu. */
  openRow?: string | null;
  /** The submenu to open the first time the menu opens, when `openRow` isn't controlled. */
  defaultOpenRow?: string;
  /** Called when the open submenu changes. Set `openRow` to take a controlled change. */
  onOpenRowChange?: (row: string | null, details: ChangeDetails<MenuOpenChangeReason>) => void;
  /** Key hint on the trigger, in UI SDK shortcut syntax (such as `"mod+k"`). The host handles the shortcut. */
  shortcut?: string;
  /** Key hints by row id, in UI SDK shortcut syntax. The host handles the shortcuts. */
  rowShortcuts?: Record<string, string>;
  /** `id` and app-owned `data-*` attributes on the default trigger button. */
  triggerProps?: ModelControlTriggerAttributes;
  /** Models to run together. With two or more, show each model's own Effort and settings instead of the single-model rows. */
  multiple?: ModelControlTarget[];
  /** Proposes new targets after a row changes. “Use one model” proposes the first target alone. */
  onMultipleChange?:
    | ((targets: ModelControlTarget[], details: ChangeDetails<ModelControlChangeReason>) => void)
    | undefined;
};

export type ModelControlState = SettingsBaseState & {
  /** The `models`. */
  models: ModelOption<unknown>[];
  /** The `levels`. */
  levels: EffortLevel[];
  /** The `contextWindows`. */
  contextWindows: ContextWindowOption[];
  /** The chosen model's `id`. */
  model: string | null;
  /** The effort level the chosen model uses, or the `effort` passed. */
  effort: string | null;
  effortDisplayLabel: string;
  /** The context window the chosen model uses, or the `contextWindow` passed. */
  contextWindow: string | null;
  /** The `actions`, while `onAction` is set. */
  actions: PickerAction<unknown>[];
  /** The `modelLabel`, else "Model". */
  modelLabel: string;
  /** The `effortLabel`, else "Effort". */
  effortLabel: string;
  /** The `contextWindowLabel`, else "Context window". */
  contextWindowLabel: string;
  /** The `moreLabel`, else "More models". */
  moreLabel: string;
  /** Whether a model without an `icon` shows its family's mark. */
  icons: boolean;
  lockedRows: ModelControlOptions["lockedRows"];
  /** The line explaining model costs, or empty. */
  costNote: string;
  /** The `costName`, else the default. */
  costName: (cost: string) => string;
  openRow: string | null;
  defaultRowPending: boolean;
  shortcut: string | undefined;
  rowShortcuts: ModelControlOptions["rowShortcuts"];
  triggerProps: ModelControlTriggerAttributes | undefined;
  multiple: ModelControlTarget[];
  canChangeTargets: boolean;
  bound: boolean;
};

/** What the trigger shows beside UI SDK `MenuTrigger`'s props: the model and its current effort. */
export type ModelControlTriggerState = MenuTriggerState & {
  /** The chosen model's name and icon, or the `label` while none is chosen. */
  model: { label: string; icon: unknown; harness: string | undefined };
  /** The effort's display `label`, available levels and chosen `value`; `undefined` without effort. */
  effort: { label: string; options: SettingsOption<unknown>[]; value: string } | undefined;
  shortcut: string | undefined;
  attributes: ModelControlTriggerAttributes & { "aria-keyshortcuts"?: string };
};

export type ModelControlApi = SettingsBaseApi & {
  /** The chosen model's `id`. */
  getModel: () => string | null;
  /** The effort level the chosen model uses, or `null` without effort. */
  getEffort: () => string | null;
  /** The context window the chosen model uses, or `null` without context windows. */
  getContextWindow: () => string | null;
  /** The visible submenu's row id, or `null` while closed. */
  getOpenRow: () => string | null;
  /** Opens the menu at a choice row, or closes just the submenu with `null`. */
  setOpenRow: (row: string | null) => boolean;
  bindOpenRow: (element: HTMLElement) => () => void;
  /**
   * Chooses a model by its `id`. Offered only while enabled. Returns `false` for an unknown or disabled model, or a
   * refused change. Throws with the reason if the row is locked.
   */
  readonly setModel: ((model: string) => boolean) | undefined;
  /**
   * Chooses an effort level by its `value`. Offered only while enabled and the chosen model has effort levels.
   * Returns `false` for an unknown or disabled level, or a refused change. Throws with the reason if locked.
   */
  readonly setEffort: ((level: string) => boolean) | undefined;
  /**
   * Chooses a context window by its `value`. Offered only while enabled and the chosen model has context windows.
   * Returns `false` for an unknown or disabled window, or a refused change. Throws with the reason if locked.
   */
  readonly setContextWindow: ((contextWindow: string) => boolean) | undefined;
  /** Runs one of the `actions` by its `id`. Offered only while `onAction` is set and the menu is enabled. */
  readonly run: ((id: string) => boolean) | undefined;
  /** The trigger's and root's name. */
  name: (state: ModelControlState) => string;
  /** Hands the trigger its props and what it shows. Called by the trigger slot. */
  triggerState: (state: ModelControlState) => ModelControlTriggerState;
};

type ModelControlSlots = Omit<SettingsBaseSlots<ModelControlState, ModelControlApi>, "trigger"> & {
  trigger: SlotDefinition<ModelControlState, ModelControlApi, BaseSlotProps, ModelControlTriggerState>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ModelControlPrimitive = ReturnType<
  typeof definePrimitive<ModelControlOptions, ModelControlState, ModelControlApi, ModelControlSlots>
>;

const NO_MODELS: ModelOption<unknown>[] = [];
const NO_LEVELS: EffortLevel[] = [];
const NO_WINDOWS: ContextWindowOption[] = [];
const NO_ACTIONS: PickerAction<unknown>[] = [];
const NO_SETTINGS: SettingsEntry<unknown>[] = [];
const NO_TARGETS: ModelControlTarget[] = [];
const USE_ONE_MODEL = "use-one-model";
const USE_ONE_ACTION = [
  { value: actionValue(USE_ONE_MODEL), label: "Use one model", icon: undefined },
] satisfies [SettingsMenuAction];

type Level = EffortLevel | ContextWindowOption;

/** The level to land on: `index` when enabled, else the highest enabled one below it, else the lowest. -1 for none. */
const nearestLevel = (options: SettingsOption<unknown>[], index: number) => {
  for (let at = Math.min(index, options.length - 1); at >= 0; at--) if (!options[at]?.disabled) return at;
  return options.findIndex((option) => !option.disabled);
};

const supported = new WeakMap<Level[], Map<string, SettingsOption<unknown>[]>>();

/** The levels as options, those `values` leaves out disabled, kept while both are. */
const levelOptions = (levels: Level[], values: string[] | undefined) => {
  const byValues = cached(supported, levels, () => new Map<string, SettingsOption<unknown>[]>());
  const key = values ? JSON.stringify(values) : "";
  let options = byValues.get(key);
  if (!options) {
    options = values
      ? levels.map((level) => (values.includes(level.value) ? level : { ...level, disabled: true }))
      : levels;
    byValues.set(key, options);
  }
  return options;
};

/** The level a model supporting `values` uses for `value`, an unknown one counting as the level at `unknown`. */
const modelLevel = (
  levels: Level[],
  values: string[] | undefined,
  value: string | null | undefined,
  unknown: number,
) => {
  const options = levelOptions(levels, values);
  const index = options.findIndex((option) => option.value === value);
  return options[nearestLevel(options, index === -1 ? unknown : index)]?.value ?? null;
};

/**
 * The effort level `model` uses for `effort`: itself when the model supports it, else the highest supported level at
 * or below it, else the lowest. An unknown `effort` counts as the middle level. `null` without levels, or for a
 * model that supports none.
 */
export function modelEffort(
  levels: EffortLevel[],
  model: Pick<ModelOption<unknown>, "efforts"> | undefined,
  effort: string | null | undefined,
): string | null {
  return modelLevel(levels, model?.efforts, effort, Math.floor((levels.length - 1) / 2));
}

/** `modelEffort` for context windows, an unknown one counting as the first. */
const modelContextWindow = (
  windows: ContextWindowOption[],
  model: Pick<ModelOption<unknown>, "contextWindows"> | undefined,
  contextWindow: string | null | undefined,
) => modelLevel(windows, model?.contextWindows, contextWindow, 0);

const iconOf = (model: ModelOption<unknown>, icons: boolean) =>
  model.icon ?? (icons ? modelIcon(model) : undefined);

type ModelLists = { main: SettingsOption<unknown>[]; more: SettingsOption<unknown>[] };

const lists = new WeakMap<
  (cost: string) => string,
  WeakMap<ModelOption<unknown>[], Map<boolean, ModelLists>>
>();
/** The models as options, those marked `more` apart, kept while the host keeps its array. */
const modelLists = (models: ModelOption<unknown>[], costName: (cost: string) => string, icons: boolean) => {
  const byIcons = cached(
    cached(lists, costName, () => new WeakMap()),
    models,
    () => new Map<boolean, ModelLists>(),
  );
  let value = byIcons.get(icons);
  if (!value) {
    value = { main: [], more: [] };
    for (const model of models) {
      const icon = iconOf(model, icons);
      (model.more ? value.more : value.main).push({
        value: model.id,
        label: model.name,
        ...(icon !== undefined && { icon }),
        ...(model.harness && { badge: model.harness }),
        ...(model.disabled && { disabled: true }),
        ...(model.cost && { meta: model.cost, metaLabel: costName(model.cost) }),
      });
    }
    byIcons.set(icons, value);
  }
  return value;
};

const ids = new WeakMap<ModelOption<unknown>[], Map<string, ModelOption<unknown>>>();
const chosenModel = ({ models, model }: Pick<ModelControlState, "models" | "model">) =>
  model === null
    ? undefined
    : cached(ids, models, () => new Map(models.map((each) => [each.id, each]))).get(model);

const OWN = {
  [MODEL_CONTROL_MODEL]: "model",
  [MODEL_CONTROL_EFFORT]: "effort",
  [MODEL_CONTROL_CONTEXT_WINDOW]: "contextWindow",
} as const;
const reserved = (id: string): id is keyof typeof OWN => Object.hasOwn(OWN, id);
const hosts = new WeakMap<SettingsEntry<unknown>[], SettingsEntry<unknown>[]>();
/** The host's settings without any that take Model Control's own ids. */
const hostSettings = (settings: SettingsEntry<unknown>[]) =>
  cached(hosts, settings, () =>
    settings.some((setting) => reserved(setting.id))
      ? settings.filter((setting) => !reserved(setting.id))
      : settings,
  );

function actionValue(id: string) {
  return `action:${id}`;
}

const targetRow = (entries: SettingsEntry<unknown>[], model: string, kind: "effort" | "setting", id = "") => {
  let key = `target:${JSON.stringify([model, kind, id])}`;
  while (entries.some((entry) => entry.id === key)) key += ":";
  return key;
};

const radios = (name: string, options: SettingsOption<unknown>[]) => ({
  type: "radio-group" as const,
  name,
  items: options.map(({ value, label, disabled }) => ({ value, label, ...(disabled && { disabled }) })),
});

/** The rows as UI SDK Menu data, as `getItems` reads them: the host's rows, and a submenu for each of Model Control's. */
const toData = (rows: SettingsMenuRow[], actions: SettingsMenuAction[]): MenuData => {
  const data: MenuData = rows.map((row) => {
    if (row.type === "toggle")
      return { type: "checkbox", value: row.id, label: row.label, disabled: !!row.lockedReason };
    return {
      type: "submenu" as const,
      label: row.label,
      disabled: !!row.lockedReason,
      items: [
        radios(
          row.id,
          row.groups.flatMap((group) => group.options),
        ),
        ...(row.more
          ? [
              {
                type: "submenu" as const,
                label: row.more.label,
                items: [radios(row.id, row.more.options)],
              },
            ]
          : []),
        ...row.actions.map(({ value, label }) => ({ value, label })),
      ],
    };
  });
  return [...data, ...actions.map(({ value, label }) => ({ value, label }))];
};

const own = (options: ModelControlOptions) => ({
  models: options.models ?? NO_MODELS,
  levels: options.levels ?? NO_LEVELS,
  effortDisplayLabel: options.effortDisplayLabel ?? "",
  contextWindows: options.contextWindows ?? NO_WINDOWS,
  actions: typeof options.onAction === "function" ? (options.actions ?? NO_ACTIONS) : NO_ACTIONS,
  modelLabel: options.modelLabel || "Model",
  effortLabel: options.effortLabel || "Effort",
  contextWindowLabel: options.contextWindowLabel || "Context window",
  moreLabel: options.moreLabel || "More models",
  icons: options.icons !== false,
  lockedRows: options.lockedRows,
  costNote: costNoteOf(options.costNote, options.models ?? NO_MODELS),
  costName: options.costName ?? defaultCostName,
  shortcut: options.shortcut,
  rowShortcuts: options.rowShortcuts,
  triggerProps: options.triggerProps,
  multiple: options.multiple ?? NO_TARGETS,
  canChangeTargets: typeof options.onMultipleChange === "function",
});

type Context = PrimitiveContext<ModelControlOptions, ModelControlState, string>;

// What the rows are built from, in the order the rows' `memo` compares them.
const ROW_KEYS = [
  "entries",
  "values",
  "models",
  "model",
  "levels",
  "effort",
  "contextWindows",
  "contextWindow",
  "actions",
  "modelLabel",
  "effortLabel",
  "contextWindowLabel",
  "moreLabel",
  "icons",
  "lockedRows",
  "costName",
  "multiple",
  "canChangeTargets",
] as const;

type RowsInput = Pick<ModelControlState, (typeof ROW_KEYS)[number]>;

const effortOf = (state: RowsInput) =>
  state.lockedRows?.effort ? state.effort : modelEffort(state.levels, chosenModel(state), state.effort);

const windowOf = (state: RowsInput) =>
  state.lockedRows?.["context-window"]
    ? state.contextWindow
    : modelContextWindow(state.contextWindows, chosenModel(state), state.contextWindow);

/** The rows: the host's toggles, then Model, Effort and Context window, each a submenu, then the host's choices. */
const modelControlRows = (input: RowsInput): SettingsMenuRow[] => {
  const host = settingsMenuRows(hostSettings(input.entries), input.values);
  if (input.multiple.length > 1) {
    return [
      ...host,
      ...input.multiple.flatMap((target) => {
        const model = chosenModel({ models: input.models, model: target.model });
        const name = model?.harness ? `${model.name} (${model.harness})` : (model?.name ?? target.model);
        const readOnlyReason = input.canChangeTargets ? undefined : "Managed by the host";
        const rows = settingsMenuRows(target.settings ?? NO_SETTINGS, target.values ?? {}).map((row) => ({
          ...row,
          id: targetRow(input.entries, target.model, "setting", row.id),
          label: `${row.label}: ${name}`,
          lockedReason: row.lockedReason ?? readOnlyReason,
        }));
        if (input.levels.length) {
          rows.unshift(
            settingsChoiceRow(
              {
                id: targetRow(input.entries, target.model, "effort"),
                label: `${input.effortLabel}: ${name}`,
                options: levelOptions(input.levels, model?.efforts),
                lockedReason: input.lockedRows?.effort || readOnlyReason,
              },
              modelEffort(input.levels, model, target.effort),
            ),
          );
        }
        return rows;
      }),
    ];
  }
  const chosen = chosenModel(input);
  const { main, more } = modelLists(input.models, input.costName, input.icons);
  const actions: SettingsMenuAction[] = input.actions.map(({ id, label, icon }) => ({
    value: actionValue(id),
    label,
    icon,
  }));
  const rows: SettingsMenuRow[] = host.filter((row) => row.type === "toggle");
  rows.push(
    settingsChoiceRow(
      {
        id: MODEL_CONTROL_MODEL,
        label: input.modelLabel,
        options: main,
        more: { label: input.moreLabel, options: more },
        actions,
        lockedReason: input.lockedRows?.model,
      },
      input.model,
    ),
  );
  // A model without them keeps the rows, their options dimmed, so choosing it doesn't resize the open menu.
  const efforts = levelOptions(input.levels, chosen?.efforts);
  if (efforts.length)
    rows.push(
      settingsChoiceRow(
        {
          id: MODEL_CONTROL_EFFORT,
          label: input.effortLabel,
          options: efforts,
          lockedReason: input.lockedRows?.effort,
        },
        effortOf(input),
      ),
    );
  const windows = levelOptions(input.contextWindows, chosen?.contextWindows);
  if (windows.length)
    rows.push(
      settingsChoiceRow(
        {
          id: MODEL_CONTROL_CONTEXT_WINDOW,
          label: input.contextWindowLabel,
          options: windows,
          lockedReason: input.lockedRows?.["context-window"],
        },
        windowOf(input),
      ),
    );
  return [...rows, ...host.filter((row) => row.type === "choice")];
};

const targetBatches = new WeakMap<object, ModelControlState["multiple"]>();

const base = settingsBase<ModelControlOptions>({
  kind: "model-control",
  label: "Model",
  extraNote: (state) => (state as ModelControlState).costNote,
  // Read from the options, for `getItems`: the rows' shape, which uncontrolled values don't change.
  toData: (options) => {
    const entries = options.settings ?? NO_SETTINGS;
    return toData(
      modelControlRows({
        ...own(options),
        entries,
        values: options.values ?? options.defaultValues ?? {},
        model: options.model ?? options.defaultModel ?? null,
        effort: options.effort ?? options.defaultEffort ?? null,
        contextWindow: options.contextWindow ?? options.defaultContextWindow ?? null,
      }),
      (options.multiple?.length ?? 0) > 1 && options.onMultipleChange ? USE_ONE_ACTION : [],
    );
  },
  rows: () => {
    const rows = memo((...input: unknown[]) =>
      modelControlRows(Object.fromEntries(ROW_KEYS.map((key, index) => [key, input[index]])) as RowsInput),
    );
    return (state) => rows(...ROW_KEYS.map((key) => (state as ModelControlState)[key]));
  },
  stored: (id, state) => (reserved(id) ? (state as ModelControlState)[OWN[id]] : undefined),
  commit: (id, value, { reason, event, source }, context) => {
    const state = context.store.get() as ModelControlState;
    if (state.multiple.length > 1) {
      const batch = targetBatches.get(context);
      const targets = batch ?? state.multiple;
      for (const target of targets) {
        const setting = target.settings?.find(
          (setting) => targetRow(state.entries, target.model, "setting", setting.id) === id,
        );
        const next =
          id === targetRow(state.entries, target.model, "effort") && typeof value === "string"
            ? { ...target, effort: value }
            : setting && { ...target, values: { ...target.values, [setting.id]: value } };
        if (next) {
          if (!context.options().onMultipleChange) return false;
          const updated = targets.map((each) => (each === target ? next : each));
          if (batch) {
            targetBatches.set(context, updated);
            return true;
          }
          return !dispatch(context, "onMultipleChange", updated, {
            reason: reason as ModelControlChangeReason,
            ...(event && { event }),
            ...(source && { source }),
          });
        }
      }
    }
    if (!reserved(id)) return undefined;
    const change = createChange(context as unknown as Context);
    return change(OWN[id], value as string, {
      reason: reason as ModelControlChangeReason,
      ...(event && { event }),
      ...(source && { source }),
    });
  },
  onAction: (value, { event, source, keepOpen }, context) => {
    const state = context.store.get() as ModelControlState;
    if (state.multiple.length > 1 && value === actionValue(USE_ONE_MODEL)) {
      if (
        dispatch(context, "onMultipleChange", state.multiple.slice(0, 1), {
          reason: "item-press",
          source,
          ...(event && { event }),
        })
      )
        keepOpen();
      return;
    }
    if (state.lockedRows?.model) {
      keepOpen();
      return;
    }
    const action = state.actions.find((each) => actionValue(each.id) === value);
    if (
      action &&
      dispatch(context, "onAction", action.id, { reason: "item-press", source, ...(event && { event }) })
    )
      keepOpen();
  },
});

/**
 * One button for the model and its effort that opens one menu: the host's toggles, then
 * Model, Effort and Context window, each a submenu showing its value, then the host's own choices. The models sit in
 * one list with their families' marks.
 */
export const modelControlPrimitive: ModelControlPrimitive = definePrimitive<
  ModelControlOptions,
  ModelControlState,
  ModelControlApi,
  ModelControlSlots
>({
  name: "kind-model-control",
  options: {
    ...base.options,
    models: "value",
    model: "value",
    defaultModel: "value",
    onModelChange: "callback",
    levels: "value",
    effortDisplayLabel: "string",
    effort: "value",
    defaultEffort: "string",
    onEffortChange: "callback",
    contextWindows: "value",
    contextWindow: "value",
    defaultContextWindow: "string",
    onContextWindowChange: "callback",
    actions: "value",
    onAction: "callback",
    modelLabel: "string",
    effortLabel: "string",
    contextWindowLabel: "string",
    moreLabel: "string",
    icons: "boolean",
    lockedRows: "value",
    costNote: "string",
    costName: "value",
    openRow: "value",
    defaultOpenRow: "string",
    onOpenRowChange: "callback",
    shortcut: "string",
    rowShortcuts: "value",
    triggerProps: "value",
    multiple: "value",
    onMultipleChange: "callback",
  },
  state: (options) => {
    const shown = own(options);
    const model = options.model ?? options.defaultModel ?? null;
    const effort = options.effort ?? options.defaultEffort ?? null;
    const contextWindow = options.contextWindow ?? options.defaultContextWindow ?? null;
    const state = {
      ...base.state(options),
      ...shown,
      model,
      effort,
      contextWindow,
      openRow: options.openRow === undefined ? (options.defaultOpenRow ?? null) : options.openRow,
      defaultRowPending: options.openRow === undefined && options.defaultOpenRow != null,
      bound: false,
    };
    // Uncontrolled, each starts on the one the chosen model uses, so the snapshot and the menu agree.
    return {
      ...state,
      effort: options.effort === undefined ? (effortOf(state) ?? effort) : effort,
      contextWindow: options.contextWindow === undefined ? (windowOf(state) ?? contextWindow) : contextWindow,
    };
  },
  sync: (options) => ({
    ...base.sync(options),
    ...own(options),
    ...(options.model === undefined ? {} : { model: options.model }),
    ...(options.effort === undefined ? {} : { effort: options.effort }),
    ...(options.contextWindow === undefined ? {} : { contextWindow: options.contextWindow }),
    ...(options.openRow === undefined ? {} : { openRow: options.openRow, defaultRowPending: false }),
  }),
  controlled: [...base.controlled, "model", "effort", "contextWindow"],
  api: (context) => {
    const { store } = context;
    const api = base.api(
      context as unknown as PrimitiveContext<ModelControlOptions, SettingsBaseState, string>,
    );
    const setValues = api.setValues;
    api.setValues = (values) => {
      const { multiple } = store.get();
      if (multiple.length < 2) return setValues(values);
      const outer = targetBatches.get(context);
      targetBatches.set(context, multiple);
      let accepted: boolean;
      let updates: ModelControlState["multiple"] | undefined;
      try {
        accepted = setValues(values);
        updates = targetBatches.get(context);
      } finally {
        if (outer) targetBatches.set(context, outer);
        else targetBatches.delete(context);
      }
      const canceled =
        updates &&
        updates !== multiple &&
        dispatch(context, "onMultipleChange", updates, { reason: "imperative" });
      return accepted && !canceled;
    };
    const change = createChange(context);
    const choose = (id: string, value: string) => api.setValue?.(id, value) ?? false;
    const choiceRow = (id: string) =>
      api.getSettings().some((row) => row.id === id && row.type === "choice" && !row.lockedReason);
    const getOpenRow = () => {
      const { open, openRow } = store.get();
      return open && openRow !== null && choiceRow(openRow) ? openRow : null;
    };
    let hoverRow: string | null = null;
    const setOpenRow = (row: string | null) => {
      if (row !== null && (!choiceRow(row) || !api.setOpen(true))) return false;
      hoverRow = null;
      if (store.get().defaultRowPending) store.set({ defaultRowPending: false });
      return store.get().openRow === row || change("openRow", row, { reason: "imperative" });
    };
    const onOpenRow = (id: string, open: boolean, details: ChangeDetails<MenuOpenChangeReason>) => {
      if (!store.get().open || (!open && store.get().openRow !== id)) return;
      if (open && !choiceRow(id)) return details.cancel();
      const next = open ? id : null;
      const { reason, source, event } = details;
      if (open) hoverRow = reason === "trigger-hover" ? id : null;
      if (
        store.get().openRow !== next &&
        !change("openRow", next, { reason, source, ...(event && { event }) })
      )
        details.cancel();
    };
    const rootOpenChange = api.composedEvents.openchange;
    api.composedEvents.openchange = (detail, event) => {
      const sub = event.target as Element;
      const id = sub.localName === "ui-menu-sub" ? sub.getAttribute("data-row") : null;
      if (id === null) return rootOpenChange?.(detail, event);
      const { value, ...rest } = detail as ChangeDetails<MenuOpenChangeReason> & { value: boolean };
      onOpenRow(id, value, { ...rest, cancel: () => event.preventDefault() });
    };
    const baseContent = api.contentState;
    const content = memo(
      (
        state: SettingsMenuContentState,
        openRow: string | null,
        shortcuts: SettingsMenuContentState["shortcuts"],
        actions: SettingsMenuAction[] | undefined,
        menuLabel: string | undefined,
      ): SettingsMenuContentState => ({
        ...state,
        openRow,
        onOpenRow,
        shortcuts,
        ...(actions && { actions }),
        ...(menuLabel && { menuLabel }),
      }),
    );
    const rowShortcuts = memo(
      (shortcuts: ModelControlOptions["rowShortcuts"], bound: boolean) =>
        shortcuts &&
        new Map(
          Object.entries(shortcuts).map(([id, keys]) => [
            id,
            { keys, aria: bound ? ariaKeyshortcuts(keys) : undefined },
          ]),
        ),
    );
    const targetsCanChange = () => {
      const { multiple, canChangeTargets } = store.get();
      return multiple.length > 1 && canChangeTargets;
    };
    api.contentState = (state) => {
      const shown = state as ModelControlState;
      return content(
        baseContent(state),
        shown.defaultRowPending ? null : getOpenRow(),
        rowShortcuts(shown.rowShortcuts, shown.bound),
        targetsCanChange() ? USE_ONE_ACTION : undefined,
        shown.triggerProps?.id ? name(shown) : undefined,
      );
    };

    // A model that doesn't support the effort or context window falls back to one at or below it, and says so.
    let previous = store.get();
    store.subscribe(() => {
      const state = store.get();
      const modelChanged = state.model !== previous.model || state.models !== previous.models;
      const effortChanged =
        modelChanged ||
        state.levels !== previous.levels ||
        (previous.lockedRows?.effort && !state.lockedRows?.effort);
      const windowChanged =
        modelChanged ||
        state.contextWindows !== previous.contextWindows ||
        (previous.lockedRows?.["context-window"] && !state.lockedRows?.["context-window"]);
      const closed = previous.open && !state.open;
      previous = state;
      if (closed) hoverRow = null;
      if (closed && state.openRow !== null && context.options().openRow === undefined)
        store.set({ openRow: null });
      if (effortChanged) {
        const level = effortOf(state);
        if (level !== null && level !== state.effort) change("effort", level, { reason: "model-change" });
      }
      if (windowChanged) {
        const latest = store.get();
        const fallback = windowOf(latest);
        if (fallback !== null && fallback !== latest.contextWindow)
          change("contextWindow", fallback, { reason: "model-change" });
      }
    });

    const trigger = memo(
      (
        label: string,
        disabled: boolean,
        modelText: string,
        icon: unknown,
        harness: string | undefined,
        options: SettingsOption<unknown>[],
        selected: SettingsOption<unknown> | undefined,
        shortcut: string | undefined,
        attributes: ModelControlTriggerAttributes,
        bound: boolean,
      ): ModelControlTriggerState => ({
        "aria-label": label,
        disabled,
        "data-kind-trigger": "",
        model: { label: modelText, icon, harness },
        effort: selected && { label: selected.label, options, value: selected.value },
        shortcut,
        attributes: {
          ...attributes,
          ...(shortcut && bound && { "aria-keyshortcuts": ariaKeyshortcuts(shortcut) }),
        },
      }),
    );

    const displayOptions = memo((label: string) => [{ value: "", label }]);
    const triggerAttributes = memo((props: ModelControlTriggerAttributes | undefined) =>
      Object.fromEntries(
        Object.entries(props ?? {}).filter(
          ([key]) =>
            key === "id" ||
            (key.startsWith("data-") &&
              !/^data-(?:(?:agent|kind|menu|model-control|ui-sdk)-|(?:slot|open|closed|disabled|popup-open)$)/.test(
                key,
              )),
        ),
      ),
    );
    const name = (state: ModelControlState) => {
      if (state.multiple.length > 1) return `${state.label}, ${state.multiple.length} models`;
      const chosen = chosenModel(state);
      const modelName = chosen
        ? `${state.label}, ${chosen.harness ? `${chosen.harness} ` : ""}${chosen.name}`
        : state.label;
      const label =
        state.effortDisplayLabel ||
        (chosen && state.levels.find((each) => each.value === effortOf(state))?.label);
      return label ? `${modelName}, ${label} ${state.effortLabel.toLocaleLowerCase()}` : modelName;
    };

    const extra: Pick<
      ModelControlApi,
      | "getModel"
      | "getEffort"
      | "getContextWindow"
      | "getOpenRow"
      | "setOpenRow"
      | "bindOpenRow"
      | "name"
      | "triggerState"
    > = {
      getModel: () => store.get().model,
      getEffort: () => effortOf(store.get()),
      getContextWindow: () => windowOf(store.get()),
      getOpenRow,
      setOpenRow,
      bindOpenRow: (element) => {
        store.set({ bound: true });
        let frame: number | undefined;
        const openDefaultRow = () => {
          const { defaultRowPending, open } = store.get();
          if (defaultRowPending && open && frame === undefined) {
            // Let Menu place its initial focus before opening the default submenu.
            frame = requestAnimationFrame(() => {
              frame = undefined;
              if (store.get().open) store.set({ defaultRowPending: false });
            });
          }
        };
        const unsubscribe = store.subscribe(openDefaultRow);
        openDefaultRow();
        const cleanup = focusOpenRow(
          element,
          () => {
            const row = getOpenRow();
            return row === hoverRow || store.get().defaultRowPending ? null : row;
          },
          store.subscribe,
        );
        return () => {
          unsubscribe();
          cleanup();
          if (frame !== undefined) cancelAnimationFrame(frame);
        };
      },
      name,
      triggerState: (state) => {
        const chosen = chosenModel(state);
        const level = state.effortDisplayLabel ? "" : effortOf(state);
        const options = state.effortDisplayLabel
          ? displayOptions(state.effortDisplayLabel)
          : levelOptions(state.levels, chosen?.efforts);
        return trigger(
          name(state),
          state.disabled,
          state.multiple.length > 1 ? `${state.multiple.length} models` : (chosen?.name ?? state.label),
          state.multiple.length > 1 ? undefined : chosen && iconOf(chosen, state.icons),
          state.multiple.length > 1 ? undefined : chosen?.harness,
          options,
          state.multiple.length > 1 ? undefined : options.find((option) => option.value === level),
          state.shortcut,
          triggerAttributes(state.triggerProps),
          state.bound,
        );
      },
    };
    const offered = (id: string, available: boolean) =>
      store.get().disabled || store.get().multiple.length > 1 || !available
        ? undefined
        : (value: string) => choose(id, value);
    // `api` has getters (`open`, `toggle`, …), which a spread would read once. Added ones are enumerable, as the
    // agent snapshot reads them.
    Object.defineProperties(api, {
      ...Object.getOwnPropertyDescriptors(extra),
      setModel: { enumerable: true, get: () => offered(MODEL_CONTROL_MODEL, true) },
      setEffort: {
        enumerable: true,
        get: () =>
          offered(
            MODEL_CONTROL_EFFORT,
            store.get().levels.length > 0 &&
              (Boolean(store.get().lockedRows?.effort) || effortOf(store.get()) !== null),
          ),
      },
      setContextWindow: {
        enumerable: true,
        get: () =>
          offered(
            MODEL_CONTROL_CONTEXT_WINDOW,
            store.get().contextWindows.length > 0 &&
              (Boolean(store.get().lockedRows?.["context-window"]) || windowOf(store.get()) !== null),
          ),
      },
      run: {
        enumerable: true,
        get: () => {
          const { actions, disabled, multiple } = store.get();
          if (multiple.length > 1)
            return !disabled && targetsCanChange()
              ? (id: string) =>
                  id === USE_ONE_MODEL &&
                  !dispatch(context, "onMultipleChange", multiple.slice(0, 1), { reason: "imperative" })
              : undefined;
          return disabled || !actions.length
            ? undefined
            : (id: string) => {
                const reason = store.get().lockedRows?.model;
                if (reason) throw new Error(reason);
                return (
                  actions.some((action) => action.id === id) &&
                  !dispatch(context, "onAction", id, { reason: "imperative" })
                );
              };
        },
      },
    });
    return api as ModelControlApi;
  },
  slots: (slot) => {
    const slots = base.slots(slot);
    return {
      ...slots,
      // A group named as the trigger is, since the agent bridge names a component by its root.
      root: slot({
        ...slots.root,
        attrs: (state, part) => ({ ...slots.root.attrs?.(state, part), "aria-label": part.api.name(state) }),
        bind: (el, part) => {
          const unbind = slots.root.bind?.(el, part);
          const unfocus = part.api.bindOpenRow(el);
          return () => {
            unbind?.();
            unfocus();
          };
        },
      }),
      trigger: slot<BaseSlotProps, ModelControlTriggerState>({
        ...slots.trigger,
        state: (state, { api }) => api.triggerState(state),
      }),
    };
  },
  agent: {
    ...base.agent,
    actions: [...base.agent.actions, "setModel", "setEffort", "setContextWindow", "run"],
    // The bridge checks every action's first argument against one list: row ids, models, levels and actions.
    items: (api: ModelControlApi) => {
      const rows = api.getSettings();
      const ids = new Set(rows.map((row) => row.id));
      const items = rows.flatMap((row) => [
        { value: row.id, label: row.label },
        ...(row.type === "choice"
          ? [
              ...row.options.map(({ value, label, disabled, disabledReason }) => ({
                value,
                label,
                disabled: !ids.has(value) && !row.lockedReason && !disabledReason && (disabled ?? false),
              })),
              ...row.actions.map(({ value, label }) => ({ value: value.slice("action:".length), label })),
            ]
          : []),
      ]);
      if (
        api
          .getItems()
          .some(
            (item) => typeof item !== "string" && "value" in item && item.value === USE_ONE_ACTION[0].value,
          )
      )
        items.push({ value: USE_ONE_MODEL, label: USE_ONE_ACTION[0].label });
      return items;
    },
  },
});
