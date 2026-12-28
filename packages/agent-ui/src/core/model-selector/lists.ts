import type { ValueStorage } from "@ui-sdk/core";
import type { PickerItem } from "../../types/index.js";
import { cached } from "../memo.js";
import { pickerLeaves } from "../picker/pages.js";

export type ModelSelectorLists = { favorites: string[]; recents: string[] };

export type ModelSelectorLabels = {
  /** The pinned models' section and rail item. */
  favorites: string;
  /** The last chosen models' section. */
  recent: string;
  /** The rail item for every model. */
  all: string;
  /** Names the rail. */
  providers: string;
  /** What shows in the pinned models' rail item while none is pinned. */
  noFavorites: string;
  /** Names the pin affordance. */
  pin: string;
  /** Names it on a pinned model. */
  unpin: string;
  /** Said after a model's name once it's pinned, and on its row. */
  pinned: string;
  /** Said after a model's name once it's unpinned. */
  unpinned: string;
};

export const defaultLabels: ModelSelectorLabels = {
  favorites: "Favorites",
  recent: "Recent",
  all: "All models",
  providers: "Providers",
  noFavorites: "Pin a model to keep it here",
  pin: "Pin",
  unpin: "Unpin",
  pinned: "pinned",
  unpinned: "unpinned",
};

/** How many chosen models are kept, and how many the Recent section shows. */
export const MAX_RECENTS = 10;
const SHOWN_RECENTS = 3;

type Store = Pick<ValueStorage, "get" | "set">;

const ids = (list: unknown) =>
  Array.isArray(list) ? list.filter((id): id is string => typeof id === "string") : undefined;

// Storage that throws or holds something else counts as empty.
export function readModelLists(storage: Store): Partial<ModelSelectorLists> {
  try {
    const saved = JSON.parse(storage.get() ?? "{}") as Partial<Record<keyof ModelSelectorLists, unknown>>;
    const favorites = ids(saved?.favorites);
    const recents = ids(saved?.recents);
    return { ...(favorites && { favorites }), ...(recents && { recents }) };
  } catch {
    return {};
  }
}

export function saveModelLists(storage: Store, lists: Partial<ModelSelectorLists>) {
  try {
    storage.set(JSON.stringify({ ...readModelLists(storage), ...lists }));
  } catch {
    // Quota or private mode: the lists last as long as the page.
  }
}

export const sameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

const modelsCache = new WeakMap<PickerItem<unknown>[], ReturnType<typeof readModels>>();

function readModels(items: PickerItem<unknown>[]) {
  const ids = new Set<string>();
  const groups = new Map<string, unknown>();
  for (const { value, group, icon } of pickerLeaves(items)) {
    ids.add(value);
    if (group !== undefined && groups.get(group) === undefined) groups.set(group, icon);
  }
  return { ids, providers: [...groups].map(([group, icon]) => ({ group, icon })) };
}

/** Every model's id, and each group once, in the order groups first appear, with the first icon among its models. */
export const modelsOf = (items: PickerItem<unknown>[]) => cached(modelsCache, items, readModels);

const without = (items: PickerItem<unknown>[], taken: Set<string>): PickerItem<unknown>[] =>
  items.flatMap((item) => {
    if (!item.items) return taken.has(item.value) ? [] : [item];
    const rest = without(item.items, taken);
    return rest.length ? [{ ...item, items: rest }] : [];
  });

/**
 * The first page's items for the rail's `tab`: `"favorites"`, `"group:<name>"`, or `"all"`, where the pinned models (without
 * a rail) and the recently chosen ones move into their own sections, so no model is listed twice.
 */
export function modelItems(
  items: PickerItem<unknown>[],
  {
    tab,
    rail,
    favorites,
    recents,
    labels,
  }: {
    tab: string;
    rail: boolean;
    favorites: string[];
    recents: string[];
    labels: Pick<ModelSelectorLabels, "favorites" | "recent">;
  },
): PickerItem<unknown>[] {
  const pinned = new Set(favorites);
  if (tab === "favorites") return pickerLeaves(items).filter((item) => pinned.has(item.value));
  if (tab !== "all") return pickerLeaves(items).filter((item) => `group:${item.group}` === tab);
  const byValue = new Map(pickerLeaves(items).map((item) => [item.value, item]));
  const top = rail ? [] : [...byValue.values()].filter((item) => pinned.has(item.value));
  const recent = [...new Set(recents)]
    .filter((id) => !pinned.has(id))
    .flatMap((id) => byValue.get(id) ?? [])
    .slice(0, SHOWN_RECENTS);
  if (!top.length && !recent.length) return items;
  return [
    ...top.map((item) => ({ ...item, group: labels.favorites })),
    ...recent.map((item) => ({ ...item, group: labels.recent })),
    ...without(items, new Set([...top, ...recent].map((item) => item.value))),
  ];
}
