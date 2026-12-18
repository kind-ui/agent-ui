import type { Connector } from "@kind-ui/agent-ui";
import {
  type ConnectorsContentState,
  type ConnectorsRow,
  type ConnectorsTriggerState,
  connectorsPrimitive,
  type MenuPartState,
} from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { MenuItemIndicator, MenuTrigger } from "@ui-sdk/solid/menu";
import { createParts } from "@ui-sdk/solid/primitive";
import { For, omit, Show } from "solid-js";
import {
  childrenOr,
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

const parts = createParts(connectorsPrimitive, { root: "div", trigger: "span", content: "div" });

export type ConnectorsProps = Omit<ComponentProps<typeof parts.Root>, "children" | "connectors"> & {
  /**
   * The connectors, whose `icon`s are image URLs, elements such as an inline `svg`, or functions returning one, which
   * draw a new copy wherever the icon shows.
   */
  connectors?: Connector<string | JSX.Element | (() => JSX.Element)>[];
  children?: JSX.Element;
};

const STATUS_MARKS = { connecting: "running", "needs-auth": "warning", error: "error" } as const;

function ToolSwitch(props: {
  value: string;
  label: string;
  description?: string | undefined;
  checked: boolean;
  disabled: boolean;
}) {
  return (
    <KindMenuCheckboxItem
      value={props.value}
      label={props.label}
      checked={props.checked}
      disabled={props.disabled}
    >
      <KindMenuItemContent label={props.label} description={props.description} />
      <MenuItemIndicator keepMounted data-menu-switch="" aria-hidden="true">
        <span data-menu-switch-thumb="" />
      </MenuItemIndicator>
    </KindMenuCheckboxItem>
  );
}

function Row(props: { row: ConnectorsRow; canToggle: boolean }) {
  return (
    <Show
      when={props.row.submenu}
      fallback={
        <KindMenuItem value={props.row.value} label={props.row.name} disabled={props.row.disabled}>
          <KindMenuItemContent
            icon={props.row.icon}
            label={props.row.name}
            description={props.row.error}
            meta={props.row.meta}
          />
          <Show when={props.row.status !== "connected"}>
            <span
              data-connectors-status=""
              data-status-mark=""
              data-status={STATUS_MARKS[props.row.status as keyof typeof STATUS_MARKS]}
              aria-hidden="true"
            />
          </Show>
        </KindMenuItem>
      }
    >
      <KindMenuSub>
        <KindMenuSubTrigger>
          <KindMenuItemContent
            icon={props.row.icon}
            label={props.row.name}
            meta={props.row.meta}
            metaLabel={props.row.metaLabel}
          />
          <span data-menu-chevron="" />
        </KindMenuSubTrigger>
        <KindMenuSubContent>
          <ToolSwitch
            value={props.row.value}
            label="All tools"
            checked={props.row.allEnabled}
            disabled={!props.canToggle}
          />
          <KindMenuSeparator />
          <For each={props.row.tools} keyed={(tool) => tool.id}>
            {(tool) => (
              <ToolSwitch
                value={tool().value}
                label={tool().name}
                description={tool().description}
                checked={tool().enabled}
                disabled={!props.canToggle}
              />
            )}
          </For>
        </KindMenuSubContent>
      </KindMenuSub>
    </Show>
  );
}

export type ConnectorsRowsProps = ConnectorsContentState;

/**
 * A row per connector: a submenu of switches, "All tools" then each tool, while it's connected, else an item showing
 * its status, which signs in when it needs to.
 */
export function ConnectorsRows(props: ConnectorsRowsProps) {
  return (
    <For each={props.rows} keyed={(row) => row.id}>
      {(row) => <Row row={row()} canToggle={props.canToggle} />}
    </For>
  );
}

/**
 * A button showing how many tools are on, which opens a menu of MCP servers: each connected one a submenu of its
 * tools' switches, the others their status, with Sign in where it's needed. Any `children` replace the trigger and
 * the content, inside UI SDK Menu.
 */
export function Connectors(props: ConnectorsProps) {
  return (
    <parts.Root {...omit(props, "children")}>
      {(menu: MenuPartState) => (
        <KindMenu {...menuProps(menu)}>{props.children ?? <DefaultParts />}</KindMenu>
      )}
    </parts.Root>
  );
}

export type ConnectorsTriggerProps = ComponentProps<typeof MenuTrigger>;

/** Opens the menu: UI SDK's `MenuTrigger`, showing a plug and how many tools are on unless you pass children. */
export function ConnectorsTrigger(props: ConnectorsTriggerProps) {
  return (
    <parts.Trigger>
      {(trigger: ConnectorsTriggerState) => (
        // Hidden from agents, which use the Connectors' own actions.
        <MenuTrigger {...menuTriggerProps(trigger)} data-agent-hidden="" {...omit(props, "children")}>
          {props.children ?? (
            <>
              <span data-menu-trigger-icon="" aria-hidden="true" />
              <span data-connectors-count="">{trigger.count}</span>
            </>
          )}
        </MenuTrigger>
      )}
    </parts.Trigger>
  );
}

export type ConnectorsContentProps = Omit<ComponentProps<typeof KindMenuContent>, "children"> & {
  /** What the menu holds, or a function of its rows: the rows by default. */
  children?: JSX.Element | ((state: ConnectorsContentState) => JSX.Element);
};

/** The menu: UI SDK's `MenuContent` holding the rows unless you pass children. Props go to it. */
export function ConnectorsContent(props: ConnectorsContentProps) {
  return (
    <parts.Content>
      {(state: ConnectorsContentState) => (
        <KindMenuContent align="start" sideOffset={6} {...omit(props, "children")}>
          {childrenOr(props.children, state, () => (
            <ConnectorsRows rows={state.rows} canToggle={state.canToggle} />
          ))}
        </KindMenuContent>
      )}
    </parts.Content>
  );
}

const DefaultParts = () => (
  <>
    <ConnectorsTrigger />
    <ConnectorsContent />
  </>
);
