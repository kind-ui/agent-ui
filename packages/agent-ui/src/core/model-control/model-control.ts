import {
  type ChangeDetails,
  createChange,
  dispatch,
  type PrimitiveContext,
  type SlotDefinition,
} from "@ui-sdk/core";
import type { MenuData } from "@ui-sdk/core/menu";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import type {
  ContextWindowOption,
  EffortLevel,
  ModelOption,
  PickerAction,
  SettingsEntry,
  SettingsOption,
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
  type SettingsMenuChoiceRow,
  type SettingsMenuRow,
  settingsBase,
  settingsChoiceRow,
  settingsData,
  settingsMenuRows,
} from "../settings-menu/base.js";
import { modelIcon } from "./icons.js";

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
};

/** What the trigger shows beside UI SDK `MenuTrigger`'s props: the model and its current effort. */
export type ModelControlTriggerState = MenuTriggerState & {
  /** The chosen model's name and icon, or the `label` while none is chosen. */
  model: { label: string; icon: unknown };
  /** The effort's display `label`, available levels and chosen `value`; `undefined` without effort. */
  effort: { label: string; options: SettingsOption<unknown>[]; value: string } | undefined;
};

export type ModelControlApi = SettingsBaseApi & {
  /** The chosen model's `id`. */
  getModel: () => string | null;
  /** The effort level the chosen model uses, or `null` without effort. */
  getEffort: () => string | null;
  /** The context window the chosen model uses, or `null` without context windows. */
  getContextWindow: () => string | null;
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

const actionValue = (id: string) => `action:${id}`;

const radios = (name: string, options: SettingsOption<unknown>[]) => ({
  type: "radio-group" as const,
  name,
  items: options.map(({ value, label, disabled }) => ({ value, label, ...(disabled && { disabled }) })),
});

/** The rows as UI SDK Menu data, as `getItems` reads them: the host's rows, and a submenu for each of Model Control's. */
const toData = (rows: SettingsMenuRow[], settings: SettingsEntry<unknown>[]): MenuData => {
  const host = settingsData(settings);
  return rows.map((row) => {
    const index = settings.findIndex((setting) => setting.id === row.id);
    if (index !== -1) return host[index] as MenuData[number];
    const choice = row as SettingsMenuChoiceRow;
    return {
      type: "submenu" as const,
      label: choice.label,
      items: [
        radios(
          choice.id,
          choice.groups.flatMap((group) => group.options),
        ),
        ...(choice.more
          ? [
              {
                type: "submenu" as const,
                label: choice.more.label,
                items: [radios(choice.id, choice.more.options)],
              },
            ]
          : []),
        ...choice.actions.map(({ value, label }) => ({ value, label })),
      ],
    };
  });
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
      hostSettings(entries),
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
    if (!reserved(id)) return undefined;
    const change = createChange(context as unknown as Context);
    return change(OWN[id], value as string, {
      reason: reason as ModelControlChangeReason,
      ...(event && { event }),
      ...(source && { source }),
    });
  },
  onAction: (value, { event, source, keepOpen }, context) => {
    if ((context.store.get() as ModelControlState).lockedRows?.model) {
      keepOpen();
      return;
    }
    const action = (context.store.get() as ModelControlState).actions.find(
      (each) => actionValue(each.id) === value,
    );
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
  },
  state: (options) => {
    const shown = own(options);
    const model = options.model ?? options.defaultModel ?? null;
    const effort = options.effort ?? options.defaultEffort ?? null;
    const contextWindow = options.contextWindow ?? options.defaultContextWindow ?? null;
    const state = { ...base.state(options), ...shown, model, effort, contextWindow };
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
  }),
  controlled: [...base.controlled, "model", "effort", "contextWindow"],
  api: (context) => {
    const { store } = context;
    const api = base.api(
      context as unknown as PrimitiveContext<ModelControlOptions, SettingsBaseState, string>,
    );
    const change = createChange(context);
    const choose = (id: string, value: string) => api.setValue?.(id, value) ?? false;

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
      previous = state;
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
        options: SettingsOption<unknown>[],
        selected: SettingsOption<unknown> | undefined,
      ): ModelControlTriggerState => ({
        "aria-label": label,
        disabled,
        "data-kind-trigger": "",
        model: { label: modelText, icon },
        effort: selected && { label: selected.label, options, value: selected.value },
      }),
    );

    const displayOptions = memo((label: string) => [{ value: "", label }]);
    const name = (state: ModelControlState) => {
      const chosen = chosenModel(state);
      const modelName = chosen ? `${state.label}, ${chosen.name}` : state.label;
      const label =
        state.effortDisplayLabel ||
        (chosen && state.levels.find((each) => each.value === effortOf(state))?.label);
      return label ? `${modelName}, ${label} ${state.effortLabel.toLocaleLowerCase()}` : modelName;
    };

    const extra: Pick<
      ModelControlApi,
      "getModel" | "getEffort" | "getContextWindow" | "name" | "triggerState"
    > = {
      getModel: () => store.get().model,
      getEffort: () => effortOf(store.get()),
      getContextWindow: () => windowOf(store.get()),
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
          chosen?.name ?? state.label,
          chosen && iconOf(chosen, state.icons),
          options,
          options.find((option) => option.value === level),
        );
      },
    };
    const offered = (id: string, available: boolean) =>
      store.get().disabled || !available ? undefined : (value: string) => choose(id, value);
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
          const { actions, disabled } = store.get();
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
      return rows.flatMap((row) => [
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
    },
  },
});
