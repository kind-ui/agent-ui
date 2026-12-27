import type { ValueStorage, VirtualItem } from "@ui-sdk/core";
import type { SegmentedControlController } from "@ui-sdk/core/segmented-control";
import type { PickerBaseState } from "../picker/base.js";
import { type ModelSelectorLabels, type ModelSelectorLists, modelsOf } from "./lists.js";

/** `"item-press"`: a person pinned with the pointer. `"shortcut"`: with Mod+D. `"restore"`: the saved list came back. */
export type ModelSelectorListChangeReason = "item-press" | "shortcut" | "imperative" | "restore";

export type ModelSelectorState = PickerBaseState<string | string[]> &
  ModelSelectorLists & {
    /** The `recents` as the list opened, so choosing a model doesn't move rows while it closes. */
    shownRecents: string[];
    /** Whether models can be pinned. */
    pinning: boolean;
    /** Whether chosen models are remembered. */
    recording: boolean;
    /** The `providerRail` option. */
    providerRail: boolean;
    /** Whether groups open pages of their models: `pages="groups"` without a rail. */
    paged: boolean;
    /** The rail's chosen item: `"all"`, `"favorites"` or `"group:<name>"`. */
    tab: string;
    /** The `labels`, over the English ones. */
    labels: ModelSelectorLabels;
    /** Mod+D as this platform writes it, `""` until the root binds. */
    shortcutLabel: string;
    /** The virtualized lines in view. */
    virtualItems: VirtualItem[];
  };

export type ModelSelectorRailItem = {
  value: string;
  /** Names it, and is its tooltip. */
  label: string;
  /** A group's first model icon, passed through untouched. */
  icon: unknown;
  /** The letter a group without an icon shows. */
  initial: string;
  /** `"all"` and `"favorites"` draw their own glyph. */
  kind: "all" | "favorites" | "group";
};

/** What the `rail` part hands UI SDK Segmented Control: pass every key to it, and render `items` inside it. */
export type ModelSelectorRailState = {
  controller: SegmentedControlController;
  defaultValue: string | null;
  orientation: "vertical" | "horizontal";
  disabled: boolean;
  "aria-label": string;
  items: ModelSelectorRailItem[];
};

export type ModelSelectorPinState = {
  pinned: boolean;
  /** The affordance's tooltip, like "Pin (⌘D)". */
  title: string;
  /** What screen readers hear after a pinned model's name. */
  pinnedLabel: string;
};

export type ModelSelectorStore = Pick<ValueStorage, "get" | "set" | "subscribe">;

const tabItem = (
  kind: ModelSelectorRailItem["kind"],
  value: string,
  label: string,
  icon?: unknown,
): ModelSelectorRailItem => ({
  value,
  label,
  icon,
  kind,
  initial: (label.trim()[0] ?? "").toLocaleUpperCase(),
});

/** "All models", "Favorites" while models can be pinned, then each group. */
export const railItems = (
  items: PickerBaseState["items"],
  pinning: boolean,
  labels: ModelSelectorLabels,
): ModelSelectorRailItem[] => [
  tabItem("all", "all", labels.all),
  ...(pinning ? [tabItem("favorites", "favorites", labels.favorites)] : []),
  ...modelsOf(items).providers.map(({ group, icon }) => tabItem("group", `group:${group}`, group, icon)),
];

type RailState = Pick<ModelSelectorState, "items" | "pinning" | "providerRail">;

/** Whether the rail shows: it needs more than "All models" to choose from. */
export const railShown = ({ items, pinning, providerRail }: RailState) =>
  providerRail && (pinning || modelsOf(items).providers.length > 1);

/** Whether the list can show `tab`. A provider that left, or a hidden rail, leaves only "all". */
export const hasTab = (state: RailState, tab: string) =>
  tab === "all" ||
  (railShown(state) &&
    (tab === "favorites"
      ? state.pinning
      : modelsOf(state.items).providers.some(({ group }) => tab === `group:${group}`)));

/** The pinned ids that name a model in the list, so ids that left the catalog don't count. */
export const pinnedModels = ({ items, favorites }: Pick<ModelSelectorState, "items" | "favorites">) => {
  const { ids } = modelsOf(items);
  return favorites.filter((id) => ids.has(id));
};
