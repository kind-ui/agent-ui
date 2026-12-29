import type { LabelDefinition } from "../messages.js";
import { PICKER_TEXT, type PickerMessages } from "../picker/messages.js";

/** Model Selector's words (`messages.modelSelector`): Picker's, with its own name, placeholder and empty text. */
export type ModelSelectorMessages = PickerMessages;

export const MODEL_SELECTOR_MESSAGES: LabelDefinition<ModelSelectorMessages> = {
  name: "modelSelector",
  defaults: {
    label: "Model",
    placeholder: "Search models…",
    emptyText: "No models found",
    ...PICKER_TEXT,
  },
};
