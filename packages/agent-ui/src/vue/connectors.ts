import {
  type ConnectorsContentState,
  type ConnectorsRow,
  type ConnectorsTriggerState,
  connectorsPrimitive,
  type MenuPartState,
} from "@kind-ui/agent-ui/core";
import { MenuItemIndicator, MenuTrigger } from "@ui-sdk/vue/menu";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, h, type PropType, type SlotsType } from "vue";
import {
  KindMenu,
  KindMenuCheckboxItem,
  KindMenuContent,
  KindMenuItem,
  KindMenuItemContent,
  KindMenuSeparator,
  KindMenuSub,
  KindMenuSubContent,
  KindMenuSubTrigger,
  menuProps,
  menuTriggerProps,
} from "./internal/menu.js";

// `@ui-sdk/vue`'s `createParts` hands the primitive an emitter for every callback, whether or not anything listens, so
// `onToolsChange` and `onSignIn`, whose presence enables the rows, are declared function props instead, which
// `@tools-change` and `@sign-in` bind.
const primitive = Object.defineProperty(
  Object.assign((options: never) => connectorsPrimitive(options), connectorsPrimitive, {
    options: { ...connectorsPrimitive.options, onToolsChange: "action", onSignIn: "action" },
  }),
  "name",
  { value: connectorsPrimitive.name },
) as typeof connectorsPrimitive;

const parts = createParts(primitive, { root: "div", trigger: "span", content: "div" });

const STATUS_MARKS = { connecting: "running", "needs-auth": "warning", error: "error" } as const;

const toolSwitch = (
  value: string,
  label: string,
  checked: boolean,
  disabled: boolean,
  description?: string,
) =>
  h(KindMenuCheckboxItem, { key: value, value, label, checked, disabled }, () => [
    h(KindMenuItemContent, { label, description }),
    h(MenuItemIndicator, { keepMounted: true, "data-menu-switch": "", "aria-hidden": "true" }, () =>
      h("span", { "data-menu-switch-thumb": "" }),
    ),
  ]);

function row(row: ConnectorsRow, canToggle: boolean) {
  if (!row.submenu)
    return h(KindMenuItem, { key: row.id, value: row.value, label: row.name, disabled: row.disabled }, () => [
      h(KindMenuItemContent, { icon: row.icon, label: row.name, description: row.error, meta: row.meta }),
      row.status === "connected"
        ? null
        : h("span", {
            "data-connectors-status": "",
            "data-status-mark": "",
            "data-status": STATUS_MARKS[row.status],
            "aria-hidden": "true",
          }),
    ]);
  return h(KindMenuSub, { key: row.id }, () => [
    h(KindMenuSubTrigger, null, () => [
      h(KindMenuItemContent, { icon: row.icon, label: row.name, meta: row.meta, metaLabel: row.metaLabel }),
      h("span", { "data-menu-chevron": "" }),
    ]),
    h(KindMenuSubContent, null, () => [
      toolSwitch(row.value, "All tools", row.allEnabled, !canToggle),
      h(KindMenuSeparator),
      ...row.tools.map((tool) =>
        toolSwitch(tool.value, tool.name, tool.enabled, !canToggle, tool.description),
      ),
    ]),
  ]);
}

/**
 * A row per connector: a submenu of switches, "All tools" then each tool, while it's connected, else an item showing
 * its status, which signs in when it needs to.
 */
export const ConnectorsRows = defineComponent({
  name: "ConnectorsRows",
  props: {
    rows: { type: Array as PropType<ConnectorsRow[]>, required: true },
    canToggle: { type: Boolean, required: true },
  },
  setup(props) {
    return () => props.rows.map((each) => row(each, props.canToggle));
  },
});

/** Opens the menu: UI SDK's `MenuTrigger`, showing a plug and how many tools are on unless you pass a slot. */
export const ConnectorsTrigger = defineComponent({
  name: "ConnectorsTrigger",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Trigger, null, {
        default: ({ state }: { state: ConnectorsTriggerState }) =>
          // Hidden from agents, which use the Connectors' own actions.
          h(
            MenuTrigger,
            { ...menuTriggerProps(state), "data-agent-hidden": "", ...attrs },
            {
              ...slots,
              default:
                slots.default ??
                (() => [
                  h("span", { "data-menu-trigger-icon": "", "aria-hidden": "true" }),
                  h("span", { "data-connectors-count": "" }, state.count),
                ]),
            },
          ),
      });
  },
});

/** The menu: UI SDK's `MenuContent` holding the rows unless you pass a slot, which gets the content's `{ state }`. Attributes go to it. */
export const ConnectorsContent = defineComponent({
  name: "ConnectorsContent",
  inheritAttrs: false,
  slots: Object as SlotsType<{
    default?: { state: ConnectorsContentState };
    render?: Record<string, unknown>;
  }>,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Content, null, {
        default: ({ state }: { state: ConnectorsContentState }) =>
          h(
            KindMenuContent,
            { align: "start", sideOffset: 6, ...attrs },
            {
              render: slots.render,
              default: () =>
                slots.default
                  ? slots.default({ state })
                  : h(ConnectorsRows, { rows: state.rows, canToggle: state.canToggle }),
            },
          ),
      });
  },
});

const defaultParts = () => [h(ConnectorsTrigger), h(ConnectorsContent)];

/**
 * A button showing how many tools are on, which opens a menu of MCP servers: each connected one a submenu of its
 * tools' switches, the others their status, with Sign in where it's needed. A default slot replaces the trigger and
 * the content, inside UI SDK Menu. `connectors`' `icon`s are image URLs or nodes such as an inline `svg`.
 */
export const Connectors = defineComponent({
  name: "Connectors",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Root, attrs, {
        ...slots,
        default: ({ state }: { state: MenuPartState }) =>
          h(KindMenu, menuProps(state), { default: slots.default ?? defaultParts }),
      });
  },
}) as unknown as typeof parts.Root;
