import type { Label, LabelDefinition } from "../messages.js";
import type { PickerSelectionMessages } from "./base.js";
import { defaultSelectionDescriptions } from "./pages.js";

/** The words every picker shares: its search, its status line, its Back row and multiple selection. */
export type PickerMessages = PickerSelectionMessages & {
  /** Names the trigger, with the chosen item's label after it, and the search field. */
  label: Label;
  /** Shown in the empty search field. */
  placeholder: Label;
  /** Shown while nothing matches the search. */
  emptyText: Label;
  /** Names the row that goes back from a page. */
  back: Label;
  /** The status line while the host's results load. */
  searching: Label;
  /** The status line once the host's search failed. */
  searchFailed: Label;
};

/** Every picker's words but its name, placeholder and empty text, for a component that spreads `pickerBase`. */
export const PICKER_TEXT = {
  back: "Back",
  searching: "Searching",
  searchFailed: "Search failed",
  selectionCount: "{count} selected",
  ...defaultSelectionDescriptions,
} satisfies Omit<PickerMessages, "label" | "placeholder" | "emptyText">;

/** Picker's words (`messages.picker`). */
export const PICKER_MESSAGES: LabelDefinition<PickerMessages> = {
  name: "picker",
  defaults: { label: "Choose", placeholder: "Search…", emptyText: "No matches", ...PICKER_TEXT },
};
