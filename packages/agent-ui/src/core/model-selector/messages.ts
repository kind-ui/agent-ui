import type { LabelDefinition } from "../messages.js";
import type { PickerSelectionMessages } from "../picker/base.js";
import { defaultSelectionDescriptions } from "../picker/pages.js";

/** Model Selector's multiple-selection words (`messages.modelSelector`). */
export type ModelSelectorMessages = PickerSelectionMessages;

export const MODEL_SELECTOR_MESSAGES: LabelDefinition<ModelSelectorMessages> = {
  name: "modelSelector",
  defaults: {
    selectionCount: "{count} selected",
    ...defaultSelectionDescriptions,
  },
};
