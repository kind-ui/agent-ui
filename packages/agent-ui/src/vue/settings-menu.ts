import {
  type MenuPartState,
  type MenuTriggerState,
  type SettingsMenuContentState,
  type SettingsMenuOptions,
  type SettingsMenuRow,
  settingsMenuPrimitive,
} from "@kind-ui/agent-ui/core";
import { MenuItemIndicator, MenuTrigger } from "@ui-sdk/vue/menu";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, Fragment, h, type PropType, type SlotsType, type VNode } from "vue";
import {
  KindMenu,
  KindMenuCheckboxItem,
  KindMenuContent,
  KindMenuGroup,
  KindMenuGroupLabel,
  KindMenuItem,
  KindMenuItemContent,
  KindMenuItemIndicator,
  KindMenuRadioGroup,
  KindMenuRadioItem,
  KindMenuSeparator,
  KindMenuSub,
  KindMenuSubContent,
  KindMenuSubTrigger,
  menuProps,
  menuTriggerProps,
} from "./internal/menu.js";
import { Kbd } from "./kbd.js";

const parts = createParts(settingsMenuPrimitive, { root: "div", trigger: "span", content: "div" });

type Entry = NonNullable<SettingsMenuOptions["settings"]>[number];
type Choice = Extract<Entry, { type: "choice" }>;
type Icon = string | VNode;

/** A setting, whose `icon` and options' `icon`s are image URLs or nodes such as an inline `svg`. */
export type SettingsMenuSetting =
  | (Extract<Entry, { type: "toggle" }> & { icon?: Icon })
  | (Omit<Choice, "options"> & { icon?: Icon; options: (Choice["options"][number] & { icon?: Icon })[] });

type ChoiceRow = Extract<SettingsMenuRow, { type: "choice" }>;

const radio = (option: ChoiceRow["options"][number]) =>
  h(
    KindMenuRadioItem,
    {
      key: option.value,
      value: option.value,
      label: option.label,
      disabled: option.disabled ?? false,
      "data-settings-reason": option.disabled && option.disabledReason ? "" : undefined,
    },
    () => [
      h(KindMenuItemIndicator, { keepMounted: true }, () =>
        h("span", { "data-menu-check": "", "aria-hidden": "true" }),
      ),
      h(KindMenuItemContent, {
        icon: option.icon,
        badge: option.badge,
        label: option.label,
        description: option.disabled ? option.disabledReason : undefined,
        meta: option.meta,
        metaLabel: option.metaLabel,
      }),
    ],
  );

/** A choice's options in one radio group, under their group labels, then its `more` submenu and its actions. */
function choices(row: ChoiceRow) {
  return [
    h(KindMenuRadioGroup, { name: row.id, value: row.value ?? null }, () =>
      row.groups.map((group, index) => {
        const radios = group.options.map(radio);
        // A labelled group sits inside the one radio group, which UI SDK keys by the setting's `id`.
        return group.label === undefined
          ? radios
          : h(KindMenuGroup, { key: index }, () => [
              h(KindMenuGroupLabel, null, () => group.label),
              ...radios,
            ]);
      }),
    ),
    row.more
      ? h(KindMenuSub, null, () => [
          h(KindMenuSubTrigger, null, () => [
            h(KindMenuItemContent, { label: row.more?.label ?? "" }),
            h("span", { "data-menu-chevron": "" }),
          ]),
          // Its own menu, so its radio group takes the setting's name too.
          h(KindMenuSubContent, null, () =>
            h(KindMenuRadioGroup, { name: row.id, value: row.value ?? null }, () =>
              row.more?.options.map(radio),
            ),
          ),
        ])
      : null,
    row.actions.length ? h(KindMenuSeparator) : null,
    ...row.actions.map((action) =>
      h(
        KindMenuItem,
        {
          key: action.value,
          value: action.value,
          label: action.label,
          disabled: !!row.lockedReason,
        },
        () => h(KindMenuItemContent, { icon: action.icon, label: action.label }),
      ),
    ),
  ];
}

type RowOptions = Pick<SettingsMenuContentState, "actions" | "onOpenRow" | "openRow" | "shortcuts">;

function rowNodes(row: SettingsMenuRow, options: RowOptions | undefined) {
  const hint = options?.shortcuts?.get(row.id);
  const shortcut = hint && h(Kbd, { keys: hint.keys, "aria-hidden": "true" });
  if (row.type === "toggle")
    return h(
      KindMenuCheckboxItem,
      {
        value: row.id,
        label: row.label,
        checked: row.checked,
        disabled: !!row.lockedReason,
        "aria-keyshortcuts": hint?.aria,
        "data-settings-reason": row.lockedReason ? "" : undefined,
      },
      () => [
        h(KindMenuItemContent, {
          icon: row.icon,
          label: row.label,
          description: row.lockedReason ?? row.description,
        }),
        shortcut,
        h(MenuItemIndicator, { keepMounted: true, "data-menu-switch": "", "aria-hidden": "true" }, () =>
          h("span", { "data-menu-switch-thumb": "" }),
        ),
      ],
    );
  return h(
    KindMenuSub,
    {
      open: options?.openRow === undefined ? undefined : options.openRow === row.id,
      onOpenChange: (open: boolean, details: Parameters<NonNullable<RowOptions["onOpenRow"]>>[2]) =>
        options?.onOpenRow?.(row.id, open, details),
    },
    () => [
      h(
        KindMenuSubTrigger,
        {
          disabled: !!row.lockedReason,
          "aria-keyshortcuts": hint?.aria,
          "data-settings-reason": row.lockedReason ? "" : undefined,
        },
        () => [
          h(KindMenuItemContent, { icon: row.icon, label: row.label, description: row.lockedReason }),
          h(
            "span",
            { "data-settings-menu-value": "" },
            row.options.map((option) =>
              h(
                "span",
                { key: option.value, "data-current": option.value === row.value ? "" : undefined },
                option.label,
              ),
            ),
          ),
          shortcut,
          h("span", { "data-menu-chevron": "" }),
        ],
      ),
      h(KindMenuSubContent, { "data-model-control-row": options?.onOpenRow ? row.id : undefined }, () =>
        choices(row),
      ),
    ],
  );
}

/**
 * The rows: a switch for each toggle, and for each choice a submenu showing its value, holding its options under their
 * group labels and any actions after them. Model Control draws its rows with it too.
 */
export const SettingsMenuRows = defineComponent({
  name: "SettingsMenuRows",
  props: {
    rows: { type: Array as PropType<SettingsMenuRow[]>, required: true },
    notes: Array as PropType<string[]>,
    options: Object as PropType<RowOptions>,
  },
  setup(props) {
    return () => [
      ...props.rows.map((row) => h(Fragment, { key: row.id }, [rowNodes(row, props.options)])),
      props.options?.actions?.length ? h(KindMenuSeparator) : null,
      ...(props.options?.actions?.map(({ value, label, icon }) =>
        h(KindMenuItem, { key: value, value, label }, () => h(KindMenuItemContent, { icon, label })),
      ) ?? []),
      props.notes?.length ? h(KindMenuSeparator) : null,
      ...(props.notes?.map((note, index) => h("span", { key: index, "data-menu-note": "" }, note)) ?? []),
    ];
  },
});

const icon = () => h("span", { "data-menu-trigger-icon": "", "aria-hidden": "true" });

/** Opens the menu: UI SDK's `MenuTrigger`, named by the `label`, showing a settings icon unless you pass a slot. */
export const SettingsMenuTrigger = defineComponent({
  name: "SettingsMenuTrigger",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Trigger, null, {
        default: ({ state }: { state: MenuTriggerState }) =>
          // Hidden from agents, which use the Settings Menu's own actions.
          h(
            MenuTrigger,
            { ...menuTriggerProps(state), "data-agent-hidden": "", ...attrs },
            {
              ...slots,
              default: slots.default ?? icon,
            },
          ),
      });
  },
});

/** The menu: UI SDK's `MenuContent` holding the rows unless you pass a slot, which gets the content's `{ state }`. Attributes go to it. */
export const SettingsMenuContent = defineComponent({
  name: "SettingsMenuContent",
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
            { align: "start", sideOffset: 6, ...attrs },
            {
              render: slots.render,
              default: () =>
                slots.default
                  ? slots.default({ state })
                  : h(SettingsMenuRows, { rows: state.rows, notes: state.notes }),
            },
          ),
      });
  },
});

const defaultParts = () => [h(SettingsMenuTrigger), h(SettingsMenuContent)];

/**
 * An icon button named "Settings" that opens a menu of settings: toggles drawn as switches, which keep the menu open,
 * and choices, each a submenu of options showing the current one. A default slot replaces the trigger and the
 * content, inside UI SDK Menu.
 */
export const SettingsMenu = defineComponent({
  name: "SettingsMenu",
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
