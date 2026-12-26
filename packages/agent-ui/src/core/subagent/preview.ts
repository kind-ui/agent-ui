import {
  createPopup,
  type PopupContentProps,
  type PopupContentState,
  type PopupPreset,
  type PopupState,
  type PopupTriggerProps,
  type PopupTriggerState,
  popupContent,
  popupState,
  popupTrigger,
  type SlotDefinition,
} from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { definePrimitive } from "../define-primitive.js";
import { hoverPopupPreset, withHover } from "../hover-popup.js";
import type { SubagentPanelItem } from "./panel.js";
import { subagentStatus } from "./subagent.js";

export function subagentPanelDetails(item: SubagentPanelItem) {
  const status = subagentStatus(item.status, item.durationSeconds);
  const model = [item.model, item.effort].filter(Boolean).join(" · ");
  const workspace = item.workspace ?? "";
  return {
    status,
    model,
    workspace,
    metadata: [status, model, workspace].filter(Boolean).join(" · "),
    summary: item.result?.trim() || item.progress?.trim() || "",
  };
}

type Options = { item?: SubagentPanelItem; openOnHover?: boolean };
type State = PopupState & { item: SubagentPanelItem | undefined };
type Api = ReturnType<typeof createPopup<Options, State, PopupPreset>>;
type Slots = {
  root: SlotDefinition<State, Api, BaseSlotProps, Record<never, never>>;
  trigger: SlotDefinition<State, Api, PopupTriggerProps & BaseSlotProps, PopupTriggerState>;
  content: SlotDefinition<State, Api, PopupContentProps & BaseSlotProps, PopupContentState>;
  mark: SlotDefinition<State, Api, BaseSlotProps, Record<never, never>>;
};

export const subagentPreviewPrimitive: ReturnType<typeof definePrimitive<Options, State, Api, Slots>> =
  definePrimitive<Options, State, Api, Slots>({
    name: "kind-subagent-preview",
    options: { item: "value", openOnHover: "boolean" },
    state: (options) => ({ ...popupState({}), item: options.item }),
    sync: ({ item }) => ({ item }),
    api: (context) =>
      createPopup({ ...context, options: () => withHover(context.options()) }, { preset: hoverPopupPreset }),
    slots: (slot) => {
      const trigger = popupTrigger(slot);
      const content = popupContent(slot);
      return {
        root: slot({}),
        trigger: slot({
          ...trigger,
          attrs: (state, part) => ({ ...trigger.attrs?.(state, part), type: "button" }),
        }),
        content: slot({
          ...content,
          attrs: (state, part) => ({
            ...content.attrs?.(state, part),
            "data-kind-popup": "",
            "aria-labelledby": undefined,
            "aria-label": state.item?.title,
          }),
        }),
        mark: slot({
          attrs: ({ item }) => ({
            "aria-hidden": "true",
            "data-status-mark": "",
            "data-status": item?.status,
          }),
        }),
      };
    },
  });
