import {
  type MenuPartState,
  type MenuTriggerState,
  type SettingsMenuContentState,
  type SettingsMenuOptions,
  type SettingsMenuRow,
  settingsMenuPrimitive,
} from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { MenuItemIndicator, MenuTrigger } from "@ui-sdk/solid/menu";
import { createParts } from "@ui-sdk/solid/primitive";
import { For, Match, omit, Show, Switch } from "solid-js";
import {
  childrenOr,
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
type Icon = string | JSX.Element | (() => JSX.Element);

/**
 * A setting, whose `icon` and options' `icon`s are image URLs, elements such as an inline `svg`, or functions returning
 * one, which draw a new copy wherever the icon shows.
 */
export type SettingsMenuSetting =
  | (Extract<Entry, { type: "toggle" }> & { icon?: Icon })
  | (Omit<Choice, "options"> & { icon?: Icon; options: (Choice["options"][number] & { icon?: Icon })[] });

export type SettingsMenuProps = Omit<ComponentProps<typeof parts.Root>, "children" | "settings"> & {
  settings?: SettingsMenuSetting[];
  children?: JSX.Element;
};

type ToggleRow = Extract<SettingsMenuRow, { type: "toggle" }>;
type ChoiceRow = Extract<SettingsMenuRow, { type: "choice" }>;

/** A choice's options in one radio group, under their group labels, then its `more` submenu and its actions. */
function Choices(props: { row: ChoiceRow }) {
  const radios = (options: () => ChoiceRow["options"]) => (
    <For each={options()} keyed={(option) => option.value}>
      {(option) => (
        <KindMenuRadioItem
          value={option().value}
          label={option().label}
          disabled={option().disabled ?? false}
          data-settings-reason={option().disabled && option().disabledReason ? "" : undefined}
        >
          <KindMenuItemIndicator keepMounted>
            <span data-menu-check="" aria-hidden="true" />
          </KindMenuItemIndicator>
          <KindMenuItemContent
            icon={option().icon}
            badge={option().badge}
            label={option().label}
            description={option().disabled ? option().disabledReason : undefined}
            meta={option().meta}
            metaLabel={option().metaLabel}
          />
        </KindMenuRadioItem>
      )}
    </For>
  );
  return (
    <>
      <KindMenuRadioGroup name={props.row.id} value={props.row.value ?? null}>
        <For each={props.row.groups} keyed={false}>
          {(group) => (
            // A labelled group sits inside the one radio group, which UI SDK keys by the setting's `id`.
            <Show when={group().label !== undefined} fallback={radios(() => group().options)}>
              <KindMenuGroup>
                <KindMenuGroupLabel>{group().label}</KindMenuGroupLabel>
                {radios(() => group().options)}
              </KindMenuGroup>
            </Show>
          )}
        </For>
      </KindMenuRadioGroup>
      <Show when={props.row.more}>
        {(more) => (
          <KindMenuSub>
            <KindMenuSubTrigger>
              <KindMenuItemContent label={more().label} />
              <span data-menu-chevron="" />
            </KindMenuSubTrigger>
            <KindMenuSubContent>
              {/* Its own menu, so its radio group takes the setting's name too. */}
              <KindMenuRadioGroup name={props.row.id} value={props.row.value ?? null}>
                {radios(() => more().options)}
              </KindMenuRadioGroup>
            </KindMenuSubContent>
          </KindMenuSub>
        )}
      </Show>
      <Show when={props.row.actions.length}>
        <KindMenuSeparator />
      </Show>
      <For each={props.row.actions} keyed={(action) => action.value}>
        {(action) => (
          <KindMenuItem value={action().value} label={action().label} disabled={!!props.row.lockedReason}>
            <KindMenuItemContent icon={action().icon} label={action().label} />
          </KindMenuItem>
        )}
      </For>
    </>
  );
}

type RowOptions = Pick<SettingsMenuContentState, "actions" | "onOpenRow" | "openRow" | "shortcuts">;

function Row(props: { row: SettingsMenuRow; options?: RowOptions }) {
  const toggle = () => props.row as ToggleRow;
  const choice = () => props.row as ChoiceRow;
  const hint = () => props.options?.shortcuts?.get(props.row.id);
  const shortcut = () => <Show when={hint()}>{(keys) => <Kbd keys={keys().keys} aria-hidden="true" />}</Show>;
  return (
    <Switch>
      <Match when={props.row.type === "toggle"}>
        <KindMenuCheckboxItem
          value={toggle().id}
          label={toggle().label}
          checked={toggle().checked}
          disabled={!!toggle().lockedReason}
          aria-keyshortcuts={hint()?.aria}
          data-settings-reason={toggle().lockedReason ? "" : undefined}
        >
          <KindMenuItemContent
            icon={toggle().icon}
            label={toggle().label}
            description={toggle().lockedReason ?? toggle().description}
          />
          {shortcut()}
          <MenuItemIndicator keepMounted data-menu-switch="" aria-hidden="true">
            <span data-menu-switch-thumb="" />
          </MenuItemIndicator>
        </KindMenuCheckboxItem>
      </Match>
      <Match when>
        <KindMenuSub
          open={props.options?.openRow === undefined ? undefined : props.options.openRow === choice().id}
          onOpenChange={(open, details) => props.options?.onOpenRow?.(choice().id, open, details)}
        >
          <KindMenuSubTrigger
            disabled={!!choice().lockedReason}
            aria-keyshortcuts={hint()?.aria}
            data-settings-reason={choice().lockedReason ? "" : undefined}
          >
            <KindMenuItemContent
              icon={choice().icon}
              label={choice().label}
              description={choice().lockedReason}
            />
            <span data-settings-menu-value="">
              <For each={choice().options} keyed={(option) => option.value}>
                {(option) => (
                  <span data-current={option().value === choice().value ? "" : undefined}>
                    {option().label}
                  </span>
                )}
              </For>
            </span>
            {shortcut()}
            <span data-menu-chevron="" />
          </KindMenuSubTrigger>
          <KindMenuSubContent data-model-control-row={props.options?.onOpenRow ? choice().id : undefined}>
            <Choices row={choice()} />
          </KindMenuSubContent>
        </KindMenuSub>
      </Match>
    </Switch>
  );
}

export type SettingsMenuRowsProps = { rows: SettingsMenuRow[]; notes?: string[]; options?: RowOptions };

/**
 * The rows: a switch for each toggle, and for each choice a submenu showing its value, holding its options under their
 * group labels and any actions after them. Model Control draws its rows with it too.
 */
export function SettingsMenuRows(props: SettingsMenuRowsProps) {
  return (
    <>
      <For each={props.rows} keyed={(row) => row.id}>
        {(row) => <Row row={row()} options={props.options} />}
      </For>
      <Show when={props.options?.actions?.length}>
        <KindMenuSeparator />
      </Show>
      <For each={props.options?.actions} keyed={(action) => action.value}>
        {(action) => (
          <KindMenuItem value={action().value} label={action().label}>
            <KindMenuItemContent icon={action().icon} label={action().label} />
          </KindMenuItem>
        )}
      </For>
      <Show when={props.notes?.length}>
        <KindMenuSeparator />
      </Show>
      <For each={props.notes} keyed={false}>
        {(note) => <span data-menu-note="">{note()}</span>}
      </For>
    </>
  );
}

/**
 * An icon button named "Settings" that opens a menu of settings: toggles drawn as switches, which keep the menu open,
 * and choices, each a submenu of options showing the current one. Any `children` replace the trigger and the content,
 * inside UI SDK Menu.
 */
export function SettingsMenu(props: SettingsMenuProps) {
  return (
    <parts.Root {...omit(props, "children")}>
      {(menu: MenuPartState) => (
        <KindMenu {...menuProps(menu)}>{props.children ?? <DefaultParts />}</KindMenu>
      )}
    </parts.Root>
  );
}

export type SettingsMenuTriggerProps = ComponentProps<typeof MenuTrigger>;

/** Opens the menu: UI SDK's `MenuTrigger`, named by the `label`, showing a settings icon unless you pass children. */
export function SettingsMenuTrigger(props: SettingsMenuTriggerProps) {
  return (
    <parts.Trigger>
      {(trigger: MenuTriggerState) => (
        // Hidden from agents, which use the Settings Menu's own actions.
        <MenuTrigger {...menuTriggerProps(trigger)} data-agent-hidden="" {...omit(props, "children")}>
          {props.children ?? <span data-menu-trigger-icon="" aria-hidden="true" />}
        </MenuTrigger>
      )}
    </parts.Trigger>
  );
}

export type SettingsMenuContentProps = Omit<ComponentProps<typeof KindMenuContent>, "children"> & {
  /** What the menu holds, or a function of its rows: the rows by default. */
  children?: JSX.Element | ((state: SettingsMenuContentState) => JSX.Element);
};

/** The menu: UI SDK's `MenuContent` holding the rows unless you pass children. Props go to it. */
export function SettingsMenuContent(props: SettingsMenuContentProps) {
  return (
    <parts.Content>
      {(state: SettingsMenuContentState) => (
        <KindMenuContent align="start" sideOffset={6} {...omit(props, "children")}>
          {childrenOr(props.children, state, () => (
            <SettingsMenuRows rows={state.rows} notes={state.notes} />
          ))}
        </KindMenuContent>
      )}
    </parts.Content>
  );
}

const DefaultParts = () => (
  <>
    <SettingsMenuTrigger />
    <SettingsMenuContent />
  </>
);
