import {
  type MenuPartState,
  type ModelControlOptions,
  type ModelControlTriggerState,
  modelControlPrimitive,
  type SettingsMenuContentState,
} from "@kind-ui/agent-ui/core";
import { MenuTrigger } from "@ui-sdk/vue/menu";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, h, type SlotsType, type VNode } from "vue";
import {
  KindMenu,
  KindMenuContent,
  KindMenuItemIcon,
  kindIcon,
  menuProps,
  menuTriggerProps,
} from "./internal/menu.js";
import { Kbd } from "./kbd.js";
import { SettingsMenuRows } from "./settings-menu.js";

// `@ui-sdk/vue`'s `createParts` hands the primitive an emitter for every callback, whether or not anything listens, so
// `onAction`, whose presence offers the `actions` and `run`, is declared a function prop instead, which `@action` binds.
const primitive = Object.defineProperty(
  Object.assign((options: never) => modelControlPrimitive(options), modelControlPrimitive, {
    options: { ...modelControlPrimitive.options, onAction: "action", onMultipleChange: "action" },
  }),
  "name",
  { value: modelControlPrimitive.name },
) as typeof modelControlPrimitive;

const parts = createParts(primitive, { root: "div", trigger: "span", content: "div" });

type Icon = string | VNode;

/** A model, whose `icon` is an image URL or a node such as an inline `svg`. */
export type ModelControlModel = Omit<NonNullable<ModelControlOptions["models"]>[number], "icon"> & {
  icon?: Icon;
};

/** An item after the models, like "Manage models", whose `icon` is an image URL or a node. */
export type ModelControlAction = Omit<NonNullable<ModelControlOptions["actions"]>[number], "icon"> & {
  icon?: Icon;
};

const triggerContent = ({ model, effort, shortcut }: ModelControlTriggerState) => [
  model.icon !== undefined ? h(KindMenuItemIcon, null, () => kindIcon(model.icon)) : null,
  model.harness
    ? h("span", { "data-kind-badge": "", "data-model-control-harness": "" }, model.harness)
    : null,
  h("span", { "data-model-control-model": "" }, model.label),
  ...(effort ? [" ", h("span", { "data-model-control-effort": "" }, effort.label)] : []),
  shortcut ? h(Kbd, { keys: shortcut, "aria-hidden": "true" }) : null,
  h("span", { "data-menu-chevron": "" }),
];

/**
 * Opens the menu: UI SDK's `MenuTrigger`, named by the `label`, the model and the effort. A default slot, which gets
 * its `{ state }` (the model, the effort and the trigger's props), replaces what it shows.
 */
export const ModelControlTrigger = defineComponent({
  name: "ModelControlTrigger",
  inheritAttrs: false,
  slots: Object as SlotsType<{
    default?: { state: ModelControlTriggerState };
    render?: Record<string, unknown>;
  }>,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Trigger, null, {
        default: ({ state }: { state: ModelControlTriggerState }) => {
          const trigger = menuTriggerProps(state);
          const shown: ModelControlTriggerState = {
            ...trigger,
            model: state.model,
            effort: state.effort,
            attributes: state.attributes,
            shortcut: state.shortcut,
          };
          // Hidden from agents, which use the Model Control's own actions.
          return h(
            MenuTrigger,
            { ...state.attributes, ...trigger, "data-agent-hidden": "", ...attrs },
            {
              render: slots.render,
              default: () => (slots.default ? slots.default({ state: shown }) : triggerContent(shown)),
            },
          );
        },
      });
  },
});

/** The menu: UI SDK's `MenuContent` holding the rows unless you pass a slot, which gets the content's `{ state }`. Attributes go to it. */
export const ModelControlContent = defineComponent({
  name: "ModelControlContent",
  inheritAttrs: false,
  slots: Object as SlotsType<{
    default?: { state: SettingsMenuContentState };
    render?: Record<string, unknown>;
  }>,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Content, null, {
        default: ({ state }: { state: SettingsMenuContentState }) =>
          h(
            KindMenuContent,
            { align: "start", sideOffset: 6, "aria-label": state.menuLabel, ...attrs },
            {
              render: slots.render,
              default: () =>
                slots.default
                  ? slots.default({ state })
                  : h(SettingsMenuRows, { rows: state.rows, notes: state.notes, options: state }),
            },
          ),
      });
  },
});

const defaultParts = () => [h(ModelControlTrigger), h(ModelControlContent)];

/**
 * One button for the model and its effort that opens one menu: your toggles, then Model,
 * Effort and Context window, each a submenu showing its value, then your own choices. A default slot replaces the
 * trigger and the content, inside UI SDK Menu.
 */
export const ModelControl = defineComponent({
  name: "ModelControl",
  inheritAttrs: false,
  setup(_, { attrs, slots, emit }) {
    const updateMultiple: NonNullable<ModelControlOptions["onMultipleChange"]> = (value) =>
      emit("update:multiple", value);
    return () =>
      h(
        parts.Root,
        {
          ...attrs,
          ...(attrs.onMultipleChange == null && attrs["onUpdate:multiple"]
            ? { onMultipleChange: updateMultiple }
            : {}),
        },
        {
          ...slots,
          default: ({ state }: { state: MenuPartState }) =>
            h(KindMenu, menuProps(state), { default: slots.default ?? defaultParts }),
        },
      );
  },
}) as unknown as typeof parts.Root;
