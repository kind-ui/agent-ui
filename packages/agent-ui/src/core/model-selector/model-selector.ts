import {
  announce,
  type BaseSlotProps,
  type ChangeDetails,
  createChange,
  createVirtualizer,
  css,
  type PrimitiveContext,
  type SlotDefinition,
  type ValueStorage,
} from "@ui-sdk/core";
import type { CommandValueChangeDetails } from "@ui-sdk/core/command";
import { createSegmentedControlController } from "@ui-sdk/core/segmented-control";
import { ariaKeyshortcuts, formatShortcut, matchesShortcut } from "@ui-sdk/core/shortcuts";
import { matchRanges, matchSegments } from "@ui-sdk/core/text-match";
import type { ModelOption, PickerItem } from "../../types/index.js";
import { costNoteOf, costName as defaultCostName } from "../cost.js";
import { definePrimitive } from "../define-primitive.js";
import { cached, memo } from "../memo.js";
import { type LabelOptions, translatorFor } from "../messages.js";
import {
  latestPickerValue,
  type PickerBaseApi,
  type PickerBaseOptions,
  type PickerBaseSlots,
  type PickerBaseState,
  type PickerCommandState,
  type PickerItemState,
  type PickerValueChangeReason,
  pickerBase,
} from "../picker/base.js";
import { keyKind, keyValue, type PickerSection, pickerLeaves } from "../picker/pages.js";
import {
  defaultLabels,
  MAX_RECENTS,
  type ModelSelectorLabels,
  type ModelSelectorLists,
  modelItems,
  readModelLists,
  sameList,
  saveModelLists,
} from "./lists.js";
import { MODEL_SELECTOR_MESSAGES, type ModelSelectorMessages } from "./messages.js";
import {
  hasTab,
  type ModelSelectorListChangeReason,
  type ModelSelectorPinState,
  type ModelSelectorRailState,
  type ModelSelectorState,
  type ModelSelectorStore,
  pinnedModels,
  railItems,
  railShown,
} from "./state.js";
import {
  entryHeight,
  firstItems,
  ROW_HEIGHT,
  rankedSections,
  VIRTUAL_THRESHOLD,
  type VirtualSection,
  virtualEntries,
  virtualSections,
} from "./virtual.js";

/** `"item-press"`: a person chose a model in the list. `"imperative"`: an `api` call, like an agent's `setValue`. */
export type ModelSelectorValueChangeReason = PickerValueChangeReason;

export type ModelSelectorSelection =
  | (Pick<PickerBaseOptions, "value" | "defaultValue" | "onValueChange"> & {
      /** Choose one model and close the popup. */
      multiple?: false;
    })
  | (Pick<PickerBaseOptions<string[]>, "value" | "defaultValue" | "onValueChange"> & {
      /** Toggle models in place, keeping the popup open. */
      multiple: true;
    });

export type ModelSelectorOptions = Omit<
  PickerBaseOptions,
  "label" | "placeholder" | "emptyText" | "value" | "defaultValue" | "onValueChange"
> &
  Omit<LabelOptions<ModelSelectorMessages>, "labels"> &
  ModelSelectorSelection & {
    /**
     * The models to choose from, grouped by their `group` in the order groups first appear. The primitive passes each
     * `icon` through to the render layer untouched.
     * @default []
     */
    models?: ModelSelectorEntry[];
    /**
     * `"groups"` lists each `group` as a row that opens a page of its models, shown with the first icon among them and
     * found by their names, so a model `id` mustn't start with `group:`. `"flat"` lists every model under its group's
     * label.
     * @default "flat"
     */
    pages?: "flat" | "groups";
    /**
     * Names the trigger, with the chosen model's name after it, and the search field.
     * @default "Model"
     */
    label?: string;
    /**
     * Shown in the empty search field.
     * @default "Search models…"
     */
    placeholder?: string;
    /**
     * Shown while no model matches the search.
     * @default "No models found"
     */
    emptyText?: string;
    /**
     * A line under the list that says what the models' `cost` means. Empty hides it.
     * @default "Cost per request, relative to the default model." while any model has a `cost`
     */
    costNote?: string;
    /**
     * What screen readers hear after a model's name for its `cost`, in place of the cost as shown.
     * @default ", 3 times the cost" for "3×", ", the same cost" for "1×", else ", " and the cost
     */
    costName?: (cost: string) => string;
    /**
     * The pinned models' ids, under "Favorites". Passing it controls them: change it in `onFavoritesChange`. Pinning
     * shows once `favorites`, `defaultFavorites` or `storage` is set.
     */
    favorites?: string[];
    /** The pinned models' ids at first, when `favorites` isn't passed. */
    defaultFavorites?: string[];
    /** Called when a model is pinned or unpinned, with every pinned id. */
    onFavoritesChange?: (favorites: string[], details: ChangeDetails<ModelSelectorListChangeReason>) => void;
    /**
     * The chosen models' ids, newest first: the first three that aren't pinned show under "Recent". Passing it controls
     * them. Recents show once `recents`, `defaultRecents` or `storage` is set.
     */
    recents?: string[];
    /** The chosen models' ids at first, when `recents` isn't passed. */
    defaultRecents?: string[];
    /** Called when choosing a model puts it first among the recent ones. */
    onRecentsChange?: (recents: string[], details: ChangeDetails<ModelSelectorListChangeReason>) => void;
    /**
     * Keeps the favorites and recents that aren't controlled, from UI SDK's `createLocalStorage`. Storage that fails is
     * ignored.
     */
    storage?: ValueStorage;
    /**
     * Shows a rail beside the list that narrows it to every model, the pinned ones or one `group`. A search still finds
     * every model. It lists the models flat, whatever `pages` says.
     * @default false
     */
    providerRail?: boolean;
    /** The words for favorites, recents, the rail and multiple selection, over the English ones. */
    labels?: Partial<ModelSelectorLabels> & LabelOptions<ModelSelectorMessages>["labels"];
  };

export type ModelSelectorEntry = ModelOption<unknown> & {
  /** Optional stable provider ID. Also used as the group label if `group` is omitted. */
  provider?: string;
  /** Explains why this model can't be chosen; also disables its row. */
  disabledReason?: string;
  /** Short capability text, such as "Vision · 128K". */
  capabilities?: string;
};

export type ModelSelectorApi = PickerBaseApi<string | string[]> & {
  /** Replaces the live value when a Web Component's `value` property is written. */
  setSelection: (value: string | string[] | null) => void;
  /** Pins a model by its id. Offered only while pinning is on and the selector is enabled. */
  readonly pin: ((id: string) => boolean) | undefined;
  /** Unpins a model by its id. Offered like `pin`. */
  readonly unpin: ((id: string) => boolean) | undefined;
  /** The pinned models' ids. */
  getFavorites: () => string[];
  /** Pins or unpins the model on a row, as a person would. */
  togglePin: (id: string, event: Event) => void;
  /** Pins or unpins the highlighted model on Mod+D. */
  pinKey: (event: KeyboardEvent) => void;
  /** Hands the rail its Segmented Control's props. Called by the rail slot. */
  railState: (state: ModelSelectorState) => ModelSelectorRailState;
  /** Follows the rail's choice. Called as its `change` bubbles. */
  readTab: () => void;
  /** Hands a row's pin its state, by its row key. */
  pinState: (state: ModelSelectorState, key: string) => ModelSelectorPinState;
  /** Hands the `rows` part the virtualized rows in view, and the height of them all. */
  virtualState: (state: ModelSelectorState) => { sections: VirtualSection[]; size: number };
  /** Renders only the rows near view in the list around `el`. Returns a cleanup. */
  bindRows: (el: HTMLElement) => () => void;
  /** Restores and saves the lists, and names the shortcut, while the root is in the page. Returns a cleanup. */
  bindLists: () => () => void;
};

type Slot<Props extends object, Public extends object = Record<never, never>> = SlotDefinition<
  ModelSelectorState,
  ModelSelectorApi,
  Props,
  Public
>;

type ModelSelectorSlots = PickerBaseSlots<ModelSelectorState, ModelSelectorApi> & {
  rail: Slot<BaseSlotProps, ModelSelectorRailState>;
  pin: Slot<BaseSlotProps & { value?: string }, ModelSelectorPinState>;
  rows: Slot<BaseSlotProps, { sections: VirtualSection[]; size: number }>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ModelSelectorPrimitive = ReturnType<
  typeof definePrimitive<ModelSelectorOptions, ModelSelectorState, ModelSelectorApi, ModelSelectorSlots>
>;

const noModels: ModelSelectorEntry[] = [];

// A provider row's value, apart from model ids, since rows and pages share one set of values.
const groupValue = (group: string) => `group:${group}`;

/** Selection and favorites key for a model; unscoped models retain their original id. */
export const modelSelectorKey = ({ provider, id }: Pick<ModelSelectorEntry, "provider" | "id">) =>
  provider === undefined ? id : `model:${JSON.stringify([provider, id])}`;

const itemOf = (
  model: ModelSelectorEntry,
  flat: boolean,
  costName: (cost: string) => string,
): PickerItem<unknown> => {
  const { name, provider, group = provider, icon, disabledReason, cost, capabilities } = model;
  const description = disabledReason?.trim() || model.description;
  const disabled = disabledReason !== undefined ? true : model.disabled;
  const meta = capabilities && cost ? `${capabilities} · ${cost}` : capabilities || cost;
  return {
    value: modelSelectorKey(model),
    label: name,
    ...(description === undefined ? {} : { description }),
    ...(meta ? { meta } : {}),
    ...(cost ? { metaLabel: `${capabilities ? `, ${capabilities}` : ""}${costName(cost)}` } : {}),
    ...(icon === undefined ? {} : { icon }),
    ...(disabled === undefined ? {} : { disabled }),
    // A search for the provider finds its models.
    ...(flat && group !== undefined ? { group, keywords: [group] } : {}),
  };
};

type Cache = WeakMap<ModelSelectorEntry[], PickerItem<unknown>[]>;
const flat = new WeakMap<(cost: string) => string, Cache>();
const grouped = new WeakMap<(cost: string) => string, Cache>();

/** Each group as a row that opens a page of its models; models without a group stay on the first page. */
const groupItems = (models: ModelSelectorEntry[], costName: (cost: string) => string) => {
  const items: PickerItem<unknown>[] = [];
  const groups = new Map<
    string,
    PickerItem<unknown> & { items: PickerItem<unknown>[]; keywords: string[] }
  >();
  for (const model of models) {
    const group = model.group ?? model.provider;
    if (group === undefined) {
      items.push(itemOf(model, false, costName));
      continue;
    }
    let row = groups.get(group);
    if (!row) {
      row = { value: groupValue(group), label: group, items: [], keywords: [] };
      groups.set(group, row);
      items.push(row);
    }
    row.icon ??= model.icon;
    row.items.push(itemOf(model, false, costName));
    // Command searches only the open page, so a provider row is found by its models' names.
    row.keywords.push(model.name, ...(model.description ? [model.description] : []));
  }
  return items;
};

/** The models as picker items, kept while the host keeps its `models` array and `costName`. */
const toItems = (
  models: ModelSelectorEntry[],
  pages: "flat" | "groups",
  costName: (cost: string) => string,
) =>
  pages === "groups"
    ? cached(
        cached(grouped, costName, () => new WeakMap()),
        models,
        (all) => groupItems(all, costName),
      )
    : cached(
        cached(flat, costName, () => new WeakMap()),
        models,
        (all) => all.map((model) => itemOf(model, true, costName)),
      );

const noIds: string[] = [];
const selectionCopies = new WeakMap<string[], string[]>();
const selectionOf = (value: string | string[] | null, multiple: boolean | undefined) =>
  multiple ? (Array.isArray(value) ? value : value === null ? noIds : [value]) : latestPickerValue(value);
const labelsCache = new WeakMap<Partial<ModelSelectorLabels>, ModelSelectorLabels>();

const presentation = (options: ModelSelectorOptions) => ({
  pinning:
    options.favorites !== undefined ||
    options.defaultFavorites !== undefined ||
    options.storage !== undefined,
  recording:
    options.recents !== undefined || options.defaultRecents !== undefined || options.storage !== undefined,
  providerRail: options.providerRail ?? false,
  // A rail lists the models flat, so only `pages="groups"` without one pages them.
  paged: options.pages === "groups" && !options.providerRail,
  labels: options.labels
    ? cached(labelsCache, options.labels, (labels) => ({ ...defaultLabels, ...labels }))
    : defaultLabels,
});

// Favorites on the rail open first, unless the chosen model isn't one of them.
const openingTab = (state: ModelSelectorState) => {
  if (!state.providerRail) return "all";
  const pinned = pinnedModels(state);
  const value = latestPickerValue(state.value);
  return pinned.length && (value === null || pinned.includes(value)) ? "favorites" : "all";
};

const searching = (state: ModelSelectorState) => state.query.trim() !== "";

const changeList = (
  context: PrimitiveContext<ModelSelectorOptions, ModelSelectorState, string>,
  key: keyof ModelSelectorLists,
  next: string[],
  reason: ModelSelectorListChangeReason,
  event?: Event,
) => createChange(context)(key, next, event ? { reason, event } : { reason });

const base = pickerBase<ModelSelectorOptions, string | string[]>({
  kind: "model-selector",
  label: "Model",
  placeholder: "Search models…",
  emptyText: "No models found",
  sharedTrigger: true,
  selectionText: (options) => translatorFor(MODEL_SELECTOR_MESSAGES, options),
  initialValue: ({ value, defaultValue, multiple }) => {
    const selected = selectionOf((value === undefined ? defaultValue : value) ?? null, multiple);
    if (!Array.isArray(selected)) return selected;
    const previous = selectionCopies.get(selected);
    if (previous && sameList(previous, selected)) return previous;
    const next = [...new Set(selected)];
    if (previous && sameList(previous, next)) return previous;
    selectionCopies.set(selected, next);
    return next;
  },
  nextValue: (value, current, options) => {
    if (!options.multiple) return value;
    const selected = Array.isArray(current) ? current : noIds;
    return selected.includes(value) ? selected.filter((id) => id !== value) : [...selected, value];
  },
  toItems: (options) =>
    toItems(
      options.models ?? noModels,
      options.providerRail ? "flat" : (options.pages ?? "flat"),
      options.costName ?? defaultCostName,
    ),
  note: (options) => costNoteOf(options.costNote, options.models ?? noModels),
  view: () => {
    const view = memo(
      (
        items: PickerItem<unknown>[],
        tab: string,
        rail: boolean,
        favorites: string[],
        recents: string[],
        favoritesLabel: string,
        recentLabel: string,
      ) =>
        modelItems(items, {
          tab,
          rail,
          favorites,
          recents,
          labels: { favorites: favoritesLabel, recent: recentLabel },
        }),
    );
    return (picker) => {
      const state = picker as ModelSelectorState;
      return view(
        state.items,
        // A search covers every model, whatever the rail shows.
        searching(state) || !state.providerRail ? "all" : state.tab,
        state.providerRail,
        state.pinning ? state.favorites : noIds,
        state.recording ? state.shownRecents : noIds,
        state.labels.favorites,
        state.labels.recent,
      );
    };
  },
  chosen: (context, value, event) => {
    const { recording, recents } = context.store.get() as ModelSelectorState;
    const next = [...new Set([value, ...recents])].slice(0, MAX_RECENTS);
    if (!recording || sameList(next, recents)) return;
    changeList(
      context as unknown as PrimitiveContext<ModelSelectorOptions, ModelSelectorState, string>,
      "recents",
      next,
      event ? "item-press" : "imperative",
      event,
    );
  },
});

const modelSelectorApi = (
  context: PrimitiveContext<ModelSelectorOptions, ModelSelectorState, string>,
): ModelSelectorApi => {
  const { store } = context;
  const picker = base.api(
    context as unknown as PrimitiveContext<ModelSelectorOptions, PickerBaseState<string | string[]>, string>,
  );
  const { commandState: listState, itemState: rowState } = picker;
  const command = () => listState(store.get()).props.controller;
  const rail = createSegmentedControlController();

  // The rail opens on the tab it mounted with, and its recent models are the ones from before this list opened.
  let openTab = store.get().tab;
  let wasOpen = store.get().open;
  const syncRail = () => {
    const state = store.get();
    const shown = rail.getValue();
    // While searching, every model shows, so no rail item is checked and choosing any one clears the search.
    const tab = searching(state) ? null : state.tab;
    if (shown !== undefined && shown !== tab) rail.setValue(tab);
  };
  store.subscribe(() => {
    const state = store.get();
    const opened = state.open && !wasOpen;
    wasOpen = state.open;
    if (opened) {
      openTab = openingTab(state);
      store.set({ tab: openTab, shownRecents: state.recents });
    } else if (!hasTab(state, state.tab)) store.set({ tab: "all" });
    // A page whose group moved into Favorites, or left the list, has nothing to show.
    const page = state.pages.at(-1);
    if (
      page !== undefined &&
      !listState(store.get()).pages.some((other) => other.page !== undefined && keyValue(other.page) === page)
    )
      command().setPages([]);
    syncRail();
  });

  // The rows in the order shown, without the disabled ones, which can't be highlighted.
  const shownKeys = () => {
    const state = commandState(store.get());
    return (state.virtual?.pages ?? state.pages)[0]?.sections.flatMap((section) =>
      section.rows.filter((row) => !row.option.disabled).map((row) => row.option.value),
    );
  };
  // Highlights `key` once the new rows render, which scrolls it into view. `null` first, so a row highlighted again
  // still scrolls. A newer search has highlighted its own best match, so it's left alone.
  const reveal = (key: () => string | undefined) => {
    const { query } = store.get();
    requestAnimationFrame(() => {
      if (store.get().query !== query) return;
      const value = key();
      command().setValue(null);
      if (value) command().setValue(value);
    });
  };

  const setPinned = (id: string, pinned: boolean, reason: ModelSelectorListChangeReason, event?: Event) => {
    const state = store.get();
    const model = pickerLeaves(state.items).find((item) => item.value === id);
    if (!state.pinning || state.disabled || !model) return false;
    if (state.favorites.includes(id) === pinned) return true;
    const next = pinned ? [...state.favorites, id] : state.favorites.filter((other) => other !== id);
    if (!changeList(context, "favorites", next, reason, event)) return false;
    announce(`${model.label} ${pinned ? state.labels.pinned : state.labels.unpinned}`, {
      priority: "polite",
    });
    return true;
  };

  const railState = memo(
    (
      items: PickerItem<unknown>[],
      pinning: boolean,
      labels: ModelSelectorLabels,
      orientation: "vertical" | "horizontal",
      disabled: boolean,
      defaultValue: string,
    ): ModelSelectorRailState => ({
      controller: rail,
      defaultValue,
      orientation,
      disabled,
      "aria-label": labels.providers,
      items: railItems(items, pinning, labels),
    }),
  );

  const isLarge = memo((items: PickerItem<unknown>[]) => pickerLeaves(items).length > VIRTUAL_THRESHOLD);
  const isVirtual = (state: ModelSelectorState) => !state.paged && isLarge(state.items);

  const onValueChange = (value: string | null, { reason }: CommandValueChangeDetails) => {
    if (reason === "item-hover" || value === null) return;
    // Command can report the highlight before the rows ranked for the new search are listed.
    queueMicrotask(() => {
      const lines = entries();
      const index = lines.findIndex((line) => line.key === value);
      if (index < 0) return;
      // The label above a section's first row comes into view with it.
      if (lines[index - 1]?.kind === "label") virtualizer.scrollToIndex(index - 1);
      virtualizer.scrollToIndex(index);
    });
  };

  // Command filters, ranks and highlights every row while only the ones near view render. It takes the rows in the
  // list's order, not the search's, so its highlight never lands on a row from the previous search.
  const data = memo((sections: PickerSection[]) =>
    sections.map(({ label, rows }) => {
      const items = rows.map(({ option: { value, label, keywords, disabled } }) => ({
        value,
        label,
        keywords,
        disabled,
      }));
      return { type: "group" as const, label: label ?? "", items };
    }),
  );
  const ranked = memo((all: PickerCommandState, query: string): PickerCommandState => {
    const sections = all.pages[0]?.sections ?? [];
    return {
      ...all,
      virtual: {
        pages: [{ page: undefined, sections: rankedSections(sections, query.trim()) }],
        props: { ...all.props, items: data(sections), onValueChange } as PickerCommandState["props"],
      },
    };
  });
  // Command shows its empty text only while it lists nothing, and footer actions are listed, so they need a status line.
  const decorated = memo(
    (
      all: PickerCommandState,
      keyshortcuts: string | undefined,
      empty: string | undefined,
      footer: boolean,
    ): PickerCommandState => ({
      ...all,
      ...(keyshortcuts ? { keyshortcuts } : {}),
      ...(empty ? (footer ? { statusText: empty } : { emptyText: empty }) : {}),
    }),
  );
  const commandState = (state: ModelSelectorState): PickerCommandState => {
    const all = listState(state);
    const listed = isVirtual(state) ? ranked(all, state.query) : all;
    const emptyFavorites =
      state.providerRail && state.tab === "favorites" && !searching(state) && !pinnedModels(state).length
        ? state.labels.noFavorites
        : undefined;
    const keyshortcuts = state.pinning && state.shortcutLabel ? ariaKeyshortcuts("mod+d") : undefined;
    return keyshortcuts || emptyFavorites
      ? decorated(listed, keyshortcuts, emptyFavorites, state.canRun)
      : listed;
  };

  const lines = memo((sections: PickerSection[]) => virtualEntries(sections));
  const entries = () => {
    const state = store.get();
    return isVirtual(state) ? lines(commandState(state).virtual?.pages[0]?.sections ?? []) : [];
  };
  let rowHeight = ROW_HEIGHT;
  let boundRows = 0;
  const virtualizer = createVirtualizer({
    count: () => entries().length,
    estimate: (index) => entryHeight(entries()[index], rowHeight),
    // The list's padding comes before the first row.
    scrollMargin: 4,
    key: (index) => entries()[index]?.key ?? String(index),
    // The highlighted row stays in the page, so the search field's `aria-activedescendant` names it.
    keep: () => {
      const value = command().getValue();
      const index = entries().findIndex((line) => line.key === value);
      return index < 0 ? [] : [index];
    },
  });
  const windowState = memo((all: ReturnType<typeof entries>, items: ModelSelectorState["virtualItems"]) => {
    // Before the virtualizer publishes, and while its items are from a longer list.
    let shown = items.filter(({ index }) => index < all.length);
    if (!shown.length) shown = firstItems(all, rowHeight);
    const size = boundRows
      ? virtualizer.size()
      : all.reduce((sum, entry) => sum + entryHeight(entry, rowHeight), 0);
    return { sections: virtualSections(all, shown), size };
  });

  // Each row's pin keeps its state, so a part only renders again when its own changes.
  const pinMemo = () =>
    memo(
      (pinned: boolean, labels: ModelSelectorLabels, shortcut: string): ModelSelectorPinState => ({
        pinned,
        title: `${pinned ? labels.unpin : labels.pin}${shortcut ? ` (${shortcut})` : ""}`,
        pinnedLabel: labels.pinned,
      }),
    );
  // By list of items, so the rows of a catalog that was replaced aren't held.
  const pinStates = new WeakMap<PickerItem<unknown>[], Map<string, ReturnType<typeof pinMemo>>>();

  const marked = new WeakMap<PickerItemState, { query: string; state: PickerItemState }>();

  let storage: ModelSelectorStore | undefined;
  let saved: ModelSelectorLists | undefined;
  let unsubscribe: (() => void) | undefined;
  let bound = false;
  let restoring = false;
  // A `storage` swapped for another replaces the lists, even with none of its own, rather than saving the old ones to it.
  const restore = (replace = false) => {
    if (!storage) return;
    const stored = readModelLists(storage);
    restoring = true;
    for (const key of ["favorites", "recents"] as const) {
      const list = stored[key] ?? (replace ? noIds : undefined);
      if (context.options()[key] === undefined && list && !sameList(list, store.get()[key]))
        changeList(context, key, list, "restore");
    }
    restoring = false;
  };
  const connect = () => {
    const swapped = storage !== undefined;
    unsubscribe?.();
    storage = context.options().storage;
    saved = undefined;
    if (!storage) return;
    restore(swapped);
    const state = store.get();
    const { favorites, recents } = state;
    saved = { favorites, recents };
    unsubscribe = storage.subscribe(() => restore());
    // A list open from the start shows what was just restored.
    if (state.open) openTab = openingTab(state);
    store.set({ shownRecents: recents, ...(state.open ? { tab: openTab } : {}) });
  };
  // Saves the lists as they change, unless the host controls them. In one write, since the storage reports each write,
  // and a list not written yet would read back as it was. A restored list isn't written back over a newer one.
  store.subscribe(() => {
    if (!storage || !saved) return;
    const lists = store.get();
    const changed: Partial<ModelSelectorLists> = {};
    for (const key of ["favorites", "recents"] as const) {
      if (saved[key] === lists[key]) continue;
      saved[key] = lists[key];
      if (!restoring && context.options()[key] === undefined) changed[key] = lists[key];
    }
    if (changed.favorites || changed.recents) saveModelLists(storage, changed);
  });

  context.onOptions((options) => {
    const { favorites, recents } = options;
    const value = store.get().value;
    store.set({
      ...(options.value !== undefined || Boolean(options.multiple) === Array.isArray(value)
        ? {}
        : { value: selectionOf(value, options.multiple) }),
      ...(favorites && !sameList(favorites, store.get().favorites) ? { favorites } : {}),
      ...(recents && !sameList(recents, store.get().recents) ? { recents } : {}),
    });
    if (bound && options.storage !== storage) connect();
  });

  return Object.defineProperties(
    picker,
    Object.getOwnPropertyDescriptors({
      commandState,
      setSelection: (value: string | string[] | null) => {
        if (context.options().multiple) {
          if (value === null || Array.isArray(value))
            store.set({ value: value === null ? noIds : [...new Set(value)] });
        } else if (value === null) store.set({ value });
        else if (typeof value === "string") picker.setValue?.(value);
      },
      get pin() {
        const { pinning, disabled } = store.get();
        return pinning && !disabled ? (id: string) => setPinned(id, true, "imperative") : undefined;
      },
      get unpin() {
        const { pinning, disabled } = store.get();
        return pinning && !disabled ? (id: string) => setPinned(id, false, "imperative") : undefined;
      },
      getFavorites: () => store.get().favorites,
      togglePin: (id: string, event: Event) => {
        setPinned(id, !store.get().favorites.includes(id), "item-press", event);
      },
      pinKey: (event: KeyboardEvent) => {
        if (!store.get().pinning || !matchesShortcut(event, "mod+d")) return;
        // Or the browser bookmarks the page.
        event.preventDefault();
        const value = command().getValue();
        if (!value || keyKind(value) !== "item") return;
        const id = keyValue(value);
        const at = shownKeys()?.indexOf(value) ?? 0;
        // The row moves, and stays highlighted, unless it left the Favorites tab: then the row now in its place is.
        if (setPinned(id, !store.get().favorites.includes(id), "shortcut", event))
          reveal(() => {
            const keys = shownKeys() ?? [];
            return keys.includes(value) ? value : (keys[at] ?? keys.at(-1));
          });
      },
      railState: (state: ModelSelectorState) =>
        railState(
          state.items,
          state.pinning,
          state.labels,
          state.presentation === "sheet" ? "horizontal" : "vertical",
          state.disabled,
          openTab,
        ),
      readTab: () => {
        const tab = rail.getValue();
        if (!tab) return;
        store.set({ tab });
        if (store.get().query) command().setQuery("");
        reveal(() => shownKeys()?.[0]);
      },
      pinState: (state: ModelSelectorState, key: string) => {
        const rows = cached(pinStates, state.items, () => new Map());
        let memoized = rows.get(key);
        if (!memoized) {
          memoized = pinMemo();
          rows.set(key, memoized);
        }
        return memoized(state.favorites.includes(keyValue(key)), state.labels, state.shortcutLabel);
      },
      // The same on Web Components, where `ui-command` reports the highlight as an event.
      composedEvents: {
        ...picker.composedEvents,
        valuechange: (detail: unknown, event: Event) => {
          if ((event.target as Element).localName !== "ui-command") return;
          const { value, ...details } = detail as { value: string | null } & CommandValueChangeDetails;
          onValueChange(value, details);
        },
      },
      itemState: (state: ModelSelectorState, key: string) => {
        const item = rowState(state, key);
        const query = state.query.trim();
        // Command doesn't mark the virtualized rows, which it doesn't render.
        if (!item || !query || !boundRows) return item;
        const last = marked.get(item);
        if (last?.query === query) return last.state;
        const { label } = item.row;
        const next = { ...item, labelSegments: matchSegments(label, matchRanges(label, query, "fuzzy")) };
        marked.set(item, { query, state: next });
        return next;
      },
      virtualState: (state: ModelSelectorState) => windowState(entries(), state.virtualItems),
      bindRows: (el: HTMLElement) => {
        const list = el.parentElement as HTMLElement;
        const row = getComputedStyle(list).getPropertyValue("--kind-picker-row-height");
        rowHeight = Number.parseFloat(row) || ROW_HEIGHT;
        const publish = () => store.set({ virtualItems: virtualizer.items() });
        const disconnect = virtualizer.connect(list);
        boundRows++;
        const stopPublishing = virtualizer.subscribe(publish);
        let listed = entries();
        const relist = store.subscribe(() => {
          if (entries() === listed) return;
          listed = entries();
          virtualizer.refresh();
          publish();
        });
        publish();
        return () => {
          boundRows--;
          relist();
          stopPublishing();
          disconnect();
        };
      },
      bindLists: () => {
        bound = true;
        store.set({ shortcutLabel: formatShortcut("mod+d") });
        connect();
        return () => {
          bound = false;
          unsubscribe?.();
          unsubscribe = undefined;
          storage = undefined;
        };
      },
    }),
  ) as unknown as ModelSelectorApi;
};

/**
 * A button that shows the chosen model and opens a searchable list of models grouped by provider, built on Picker:
 * the search sits in the popup, and `actions` add footer rows like "More models". Models can be pinned, the recent ones
 * remembered, and a rail narrows a long list by provider; above 100 models only the rows near view render.
 */
export const modelSelectorPrimitive: ModelSelectorPrimitive = definePrimitive<
  ModelSelectorOptions,
  ModelSelectorState,
  ModelSelectorApi,
  ModelSelectorSlots
>({
  name: "kind-model-selector",
  options: {
    ...base.options,
    multiple: "boolean",
    models: "value",
    pages: "string",
    costNote: "string",
    costName: "value",
    favorites: "value",
    defaultFavorites: "value",
    onFavoritesChange: "callback",
    recents: "value",
    defaultRecents: "value",
    onRecentsChange: "callback",
    storage: "value",
    providerRail: "boolean",
    messages: "value",
    labels: "value",
  },
  state: (options) => {
    const state: ModelSelectorState = {
      ...base.state(options),
      ...presentation(options),
      favorites: options.favorites ?? options.defaultFavorites ?? noIds,
      recents: options.recents ?? options.defaultRecents ?? noIds,
      shownRecents: options.recents ?? options.defaultRecents ?? noIds,
      tab: "all",
      shortcutLabel: "",
      virtualItems: [],
    };
    state.tab = openingTab(state);
    return state;
  },
  sync: (options) => ({ ...base.sync(options), ...presentation(options) }),
  controlled: ["open", "value", "favorites", "recents"],
  api: modelSelectorApi,
  slots: (slot) => {
    const picker = base.slots(slot);
    return {
      ...picker,
      root: { ...picker.root, bind: (_el, { api }) => api.bindLists() },
      command: { ...picker.command, on: { keydown: (event, { api }) => api.pinKey(event as KeyboardEvent) } },
      rail: slot<BaseSlotProps, ModelSelectorRailState>({
        present: (state) => railShown(state),
        state: (state, { api }) => api.railState(state),
        attrs: () => ({ "data-picker-part": "rail" }),
        // A press keeps focus in the search field; the radio still checks.
        on: {
          change: (_event, { api }) => api.readTab(),
          mousedown: (event) => event.preventDefault(),
        },
      }),
      pin: slot<BaseSlotProps & { value?: string }, ModelSelectorPinState>({
        props: { value: "string" },
        present: (state) => state.pinning,
        state: (state, { api, props }) => api.pinState(state, props.value ?? ""),
        attrs: (state, { api, props }) => {
          const { pinned } = api.pinState(state, props.value ?? "");
          return { "data-picker-part": "pin", "data-pinned": pinned ? "" : undefined };
        },
        // Cancels the row's press, so pinning doesn't choose the model.
        on: {
          click: (event, { api, props }) => {
            event.preventDefault();
            api.togglePin(keyValue(props.value ?? ""), event);
          },
        },
      }),
      rows: slot<BaseSlotProps, { sections: VirtualSection[]; size: number }>({
        state: (state, { api }) => api.virtualState(state),
        attrs: (state, { api }) => ({
          "data-picker-part": "rows",
          // As tall as every row, so the list scrolls as far as they all would.
          style: css({ "--kind-model-selector-rows": `${api.virtualState(state).size}px` }),
        }),
        bind: (el, { api }) => api.bindRows(el),
      }),
    };
  },
  agent: { ...base.agent, actions: [...base.agent.actions, "pin", "unpin"] },
});
