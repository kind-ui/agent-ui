"use client";

import {
  type SettingsMenuContentState,
  type SettingsMenuOptions,
  type SettingsMenuRow,
  settingsMenuPrimitive,
} from "@kind-ui/agent-ui/core";
import { MenuItemIndicator, MenuTrigger } from "@ui-sdk/react/menu";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps, ReactElement, ReactNode } from "react";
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
} from "./internal/menu.js";
import { Kbd } from "./kbd.js";

const parts = createParts(settingsMenuPrimitive, { root: "div", trigger: "span", content: "div" });

type Entry = NonNullable<SettingsMenuOptions["settings"]>[number];
type Choice = Extract<Entry, { type: "choice" }>;
type Icon = string | ReactElement;

/** A setting, whose `icon` and options' `icon`s are image URLs or elements such as an inline `svg`. */
export type SettingsMenuSetting =
  | (Extract<Entry, { type: "toggle" }> & { icon?: Icon })
  | (Omit<Choice, "options"> & { icon?: Icon; options: (Choice["options"][number] & { icon?: Icon })[] });

export type SettingsMenuProps = Omit<ComponentProps<typeof parts.Root>, "children" | "settings"> & {
  settings?: SettingsMenuSetting[];
  children?: ReactNode;
};

type ChoiceRow = Extract<SettingsMenuRow, { type: "choice" }>;

function Radio({ option }: { option: ChoiceRow["options"][number] }) {
  return (
    <KindMenuRadioItem
      value={option.value}
      label={option.label}
      disabled={option.disabled ?? false}
      data-settings-reason={option.disabled && option.disabledReason ? "" : undefined}
    >
      <KindMenuItemIndicator keepMounted>
        <span data-menu-check="" aria-hidden="true" />
      </KindMenuItemIndicator>
      <KindMenuItemContent
        icon={option.icon}
        badge={option.badge}
        label={option.label}
        description={option.disabled ? option.disabledReason : undefined}
        meta={option.meta}
        metaLabel={option.metaLabel}
      />
    </KindMenuRadioItem>
  );
}

/** A choice's options in one radio group, under their group labels, then its `more` submenu and its actions. */
function Choices({ row }: { row: ChoiceRow }) {
  return (
    <>
      <KindMenuRadioGroup name={row.id} value={row.value ?? null}>
        {row.groups.map((group, index) => {
          const radios = group.options.map((option) => <Radio key={option.value} option={option} />);
          // A labelled group sits inside the one radio group, which UI SDK keys by the setting's `id`.
          return group.label === undefined ? (
            radios
          ) : (
            <KindMenuGroup key={index}>
              <KindMenuGroupLabel>{group.label}</KindMenuGroupLabel>
              {radios}
            </KindMenuGroup>
          );
        })}
      </KindMenuRadioGroup>
      {row.more ? (
        <KindMenuSub>
          <KindMenuSubTrigger>
            <KindMenuItemContent label={row.more.label} />
            <span data-menu-chevron="" />
          </KindMenuSubTrigger>
          <KindMenuSubContent>
            {/* Its own menu, so its radio group takes the setting's name too. */}
            <KindMenuRadioGroup name={row.id} value={row.value ?? null}>
              {row.more.options.map((option) => (
                <Radio key={option.value} option={option} />
              ))}
            </KindMenuRadioGroup>
          </KindMenuSubContent>
        </KindMenuSub>
      ) : null}
      {row.actions.length ? <KindMenuSeparator /> : null}
      {row.actions.map((action) => (
        <KindMenuItem
          key={action.value}
          value={action.value}
          label={action.label}
          disabled={!!row.lockedReason}
        >
          <KindMenuItemContent icon={action.icon} label={action.label} />
        </KindMenuItem>
      ))}
    </>
  );
}

function Row({ row, options }: { row: SettingsMenuRow; options?: SettingsMenuRowsOptions | undefined }) {
  const hint = options?.shortcuts?.get(row.id);
  const shortcut = hint && <Kbd keys={hint.keys} aria-hidden="true" />;
  if (row.type === "toggle")
    return (
      <KindMenuCheckboxItem
        value={row.id}
        label={row.label}
        checked={row.checked}
        disabled={!!row.lockedReason}
        aria-keyshortcuts={hint?.aria}
        data-settings-reason={row.lockedReason ? "" : undefined}
      >
        <KindMenuItemContent
          icon={row.icon}
          label={row.label}
          description={row.lockedReason ?? row.description}
        />
        {shortcut}
        <MenuItemIndicator keepMounted data-menu-switch="" aria-hidden="true">
          <span data-menu-switch-thumb="" />
        </MenuItemIndicator>
      </KindMenuCheckboxItem>
    );
  return (
    <KindMenuSub
      {...(options?.openRow !== undefined && { open: options.openRow === row.id })}
      onOpenChange={(open, details) => options?.onOpenRow?.(row.id, open, details)}
    >
      <KindMenuSubTrigger
        disabled={!!row.lockedReason}
        aria-keyshortcuts={hint?.aria}
        data-settings-reason={row.lockedReason ? "" : undefined}
      >
        <KindMenuItemContent icon={row.icon} label={row.label} description={row.lockedReason} />
        <span data-settings-menu-value="">
          {row.options.map((option) => (
            <span key={option.value} data-current={option.value === row.value ? "" : undefined}>
              {option.label}
            </span>
          ))}
        </span>
        {shortcut}
        <span data-menu-chevron="" />
      </KindMenuSubTrigger>
      <KindMenuSubContent data-model-control-row={options?.onOpenRow ? row.id : undefined}>
        <Choices row={row} />
      </KindMenuSubContent>
    </KindMenuSub>
  );
}

type SettingsMenuRowsOptions = Pick<
  SettingsMenuContentState,
  "actions" | "onOpenRow" | "openRow" | "shortcuts"
>;
export type SettingsMenuRowsProps = {
  rows: SettingsMenuRow[];
  notes?: string[];
  options?: SettingsMenuRowsOptions | undefined;
};

/**
 * The rows: a switch for each toggle, and for each choice a submenu showing its value, holding its options under their
 * group labels and any actions after them. Model Control draws its rows with it too.
 */
export function SettingsMenuRows({ rows, notes, options }: SettingsMenuRowsProps) {
  return (
    <>
      {rows.map((row) => (
        <Row key={row.id} row={row} options={options} />
      ))}
      {options?.actions?.length ? <KindMenuSeparator /> : null}
      {options?.actions?.map(({ value, label, icon }) => (
        <KindMenuItem key={value} value={value} label={label}>
          <KindMenuItemContent icon={icon} label={label} />
        </KindMenuItem>
      ))}
      {notes?.length ? <KindMenuSeparator /> : null}
      {notes?.map((note, index) => (
        <span key={index} data-menu-note="">
          {note}
        </span>
      ))}
    </>
  );
}

/**
 * An icon button named "Settings" that opens a menu of settings: toggles drawn as switches, which keep the menu open,
 * and choices, each a submenu of options showing the current one. Any `children` replace the trigger and the content,
 * inside UI SDK Menu.
 */
export function SettingsMenu({ children = DEFAULT_PARTS, ...props }: SettingsMenuProps) {
  return <parts.Root {...props}>{(menu) => <KindMenu {...menu}>{children}</KindMenu>}</parts.Root>;
}

export type SettingsMenuTriggerProps = ComponentProps<typeof MenuTrigger>;

/** Opens the menu: UI SDK's `MenuTrigger`, named by the `label`, showing a settings icon unless you pass children. */
export function SettingsMenuTrigger({ children = ICON, ...props }: SettingsMenuTriggerProps) {
  return (
    <parts.Trigger>
      {(trigger) => (
        // Hidden from agents, which use the Settings Menu's own actions.
        <MenuTrigger {...trigger} data-agent-hidden="" {...props}>
          {children}
        </MenuTrigger>
      )}
    </parts.Trigger>
  );
}

export type SettingsMenuContentProps = Omit<ComponentProps<typeof KindMenuContent>, "children"> & {
  /** What the menu holds, or a function of its rows: the rows by default. */
  children?: ReactNode | ((state: SettingsMenuContentState) => ReactNode);
};

/** The menu: UI SDK's `MenuContent` holding the rows unless you pass children. Props go to it. */
export function SettingsMenuContent({ children = DEFAULT_ROWS, ...props }: SettingsMenuContentProps) {
  return (
    <parts.Content>
      {(state) => (
        <KindMenuContent align="start" sideOffset={6} {...props}>
          {typeof children === "function" ? children(state) : children}
        </KindMenuContent>
      )}
    </parts.Content>
  );
}

const DEFAULT_ROWS = ({ rows, notes }: SettingsMenuContentState) => (
  <SettingsMenuRows rows={rows} notes={notes} />
);

// Shared, so an update doesn't render the default parts' wrappers again.
const ICON = <span data-menu-trigger-icon="" aria-hidden="true" />;
const DEFAULT_PARTS = (
  <>
    <SettingsMenuTrigger />
    <SettingsMenuContent />
  </>
);
