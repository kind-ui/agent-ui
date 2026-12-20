"use client";

import type { Connector } from "@kind-ui/agent-ui";
import { type ConnectorsContentState, type ConnectorsRow, connectorsPrimitive } from "@kind-ui/agent-ui/core";
import { MenuItemIndicator, MenuTrigger } from "@ui-sdk/react/menu";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps, ReactElement, ReactNode } from "react";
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
} from "./internal/menu.js";

const parts = createParts(connectorsPrimitive, { root: "div", trigger: "span", content: "div" });

export type ConnectorsProps = Omit<ComponentProps<typeof parts.Root>, "children" | "connectors"> & {
  /** The connectors, whose `icon`s are image URLs or elements such as an inline `svg`. */
  connectors?: Connector<string | ReactElement>[];
  children?: ReactNode;
};

const STATUS_MARKS = { connecting: "running", "needs-auth": "warning", error: "error" } as const;

function Switch({
  value,
  label,
  description,
  checked,
  disabled,
}: {
  value: string;
  label: string;
  description?: string | undefined;
  checked: boolean;
  disabled: boolean;
}) {
  return (
    <KindMenuCheckboxItem value={value} label={label} checked={checked} disabled={disabled}>
      <KindMenuItemContent label={label} description={description} />
      <MenuItemIndicator keepMounted data-menu-switch="" aria-hidden="true">
        <span data-menu-switch-thumb="" />
      </MenuItemIndicator>
    </KindMenuCheckboxItem>
  );
}

function Row({ row, canToggle }: { row: ConnectorsRow; canToggle: boolean }) {
  if (!row.submenu)
    return (
      <KindMenuItem value={row.value} label={row.name} disabled={row.disabled}>
        <KindMenuItemContent icon={row.icon} label={row.name} description={row.error} meta={row.meta} />
        {row.status === "connected" ? null : (
          <span
            data-connectors-status=""
            data-status-mark=""
            data-status={STATUS_MARKS[row.status]}
            aria-hidden="true"
          />
        )}
      </KindMenuItem>
    );
  return (
    <KindMenuSub>
      <KindMenuSubTrigger>
        <KindMenuItemContent icon={row.icon} label={row.name} meta={row.meta} metaLabel={row.metaLabel} />
        <span data-menu-chevron="" />
      </KindMenuSubTrigger>
      <KindMenuSubContent>
        <Switch value={row.value} label="All tools" checked={row.allEnabled} disabled={!canToggle} />
        <KindMenuSeparator />
        {row.tools.map((tool) => (
          <Switch
            key={tool.id}
            value={tool.value}
            label={tool.name}
            description={tool.description}
            checked={tool.enabled}
            disabled={!canToggle}
          />
        ))}
      </KindMenuSubContent>
    </KindMenuSub>
  );
}

export type ConnectorsRowsProps = ConnectorsContentState;

/**
 * A row per connector: a submenu of switches, "All tools" then each tool, while it's connected, else an item showing
 * its status, which signs in when it needs to.
 */
export function ConnectorsRows({ rows, canToggle }: ConnectorsRowsProps) {
  return rows.map((row) => <Row key={row.id} row={row} canToggle={canToggle} />);
}

/**
 * A button showing how many tools are on, which opens a menu of MCP servers: each connected one a submenu of its
 * tools' switches, the others their status, with Sign in where it's needed. Any `children` replace the trigger and
 * the content, inside UI SDK Menu.
 */
export function Connectors({ children = DEFAULT_PARTS, ...props }: ConnectorsProps) {
  return <parts.Root {...props}>{(menu) => <KindMenu {...menu}>{children}</KindMenu>}</parts.Root>;
}

export type ConnectorsTriggerProps = ComponentProps<typeof MenuTrigger>;

/** Opens the menu: UI SDK's `MenuTrigger`, showing a plug and how many tools are on unless you pass children. */
export function ConnectorsTrigger({ children, ...props }: ConnectorsTriggerProps) {
  return (
    <parts.Trigger>
      {({ count, ...trigger }) => (
        // Hidden from agents, which use the Connectors' own actions.
        <MenuTrigger {...trigger} data-agent-hidden="" {...props}>
          {children ?? (
            <>
              <span data-menu-trigger-icon="" aria-hidden="true" />
              <span data-connectors-count="">{count}</span>
            </>
          )}
        </MenuTrigger>
      )}
    </parts.Trigger>
  );
}

export type ConnectorsContentProps = Omit<ComponentProps<typeof KindMenuContent>, "children"> & {
  /** What the menu holds, or a function of its rows: the rows by default. */
  children?: ReactNode | ((state: ConnectorsContentState) => ReactNode);
};

/** The menu: UI SDK's `MenuContent` holding the rows unless you pass children. Props go to it. */
export function ConnectorsContent({ children = DEFAULT_ROWS, ...props }: ConnectorsContentProps) {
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

const DEFAULT_ROWS = (state: ConnectorsContentState) => <ConnectorsRows {...state} />;

// Shared, so an update doesn't render the default parts' wrappers again.
const DEFAULT_PARTS = (
  <>
    <ConnectorsTrigger />
    <ConnectorsContent />
  </>
);
