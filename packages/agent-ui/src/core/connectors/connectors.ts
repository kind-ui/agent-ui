import { type ActionDetails, type ChangeDetails, dispatch, type SlotDefinition } from "@ui-sdk/core";
import type { MenuData } from "@ui-sdk/core/menu";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import type { Connector } from "../../types/index.js";
import { definePrimitive } from "../define-primitive.js";
import { cached, memo } from "../memo.js";
import {
  type MenuBaseApi,
  type MenuBaseOptions,
  type MenuBaseSlots,
  type MenuBaseState,
  type MenuTriggerState,
  menuBase,
} from "../menu-base.js";

/** `"item-press"`: a person toggled a tool or all of a connector's. `"imperative"`: an `api` call, like an agent's. */
export type ConnectorsChangeReason = "item-press" | "imperative";

/** Which tools of which connector turn on or off: one tool, or every tool that differs for "All tools". */
export type ConnectorsToolsChange = { connector: string; tools: string[]; enabled: boolean };

export type ConnectorsOptions = MenuBaseOptions & {
  /**
   * The MCP servers, in order, each with its status and, while connected, its tools. Every `id` is unique, and every
   * tool's `id` within its connector. The primitive passes each `icon` through to the render layer untouched.
   * @default []
   */
  connectors?: Connector<unknown>[];
  /**
   * Names the trigger, which also says how many tools are on.
   * @default "Connectors"
   */
  label?: string;
  /**
   * Called when a person or an `api` call turns tools on or off. The host owns each tool's `enabled`: pass the new
   * `connectors` back. Cancel it to refuse. Without it, the switches are disabled.
   */
  onToolsChange?:
    | ((change: ConnectorsToolsChange, details: ChangeDetails<ConnectorsChangeReason>) => void)
    | undefined;
  /** Called with a connector's `id` when a person chooses one that needs sign-in. Without it, those are disabled. */
  onSignIn?: ((connector: string, details: ActionDetails) => void) | undefined;
};

/** A tool's switch. */
export type ConnectorsToolRow = {
  id: string;
  name: string;
  description: string | undefined;
  enabled: boolean;
  /** The checkbox item's value in UI SDK Menu. */
  value: string;
};

/**
 * A connector's row: a submenu of its tools while it's connected and has some, else a plain item, which signs in
 * when the status is `"needs-auth"` and is disabled otherwise.
 */
export type ConnectorsRow = {
  id: string;
  name: string;
  icon: unknown;
  status: Connector["status"];
  /** The `error`, while the status is `"error"`. */
  error: string | undefined;
  tools: ConnectorsToolRow[];
  /** Whether every tool is on, which checks "All tools". */
  allEnabled: boolean;
  /** Whether the row opens a submenu of its tools. */
  submenu: boolean;
  /** The value of the "All tools" checkbox item, or of the plain item. */
  value: string;
  /** Trailing words: "3 of 5", "No tools", "Sign in", "Connecting" or "Failed". */
  meta: string;
  /** What screen readers hear in place of `meta`, like "3 of 5 tools on". */
  metaLabel: string | undefined;
  /** Whether the plain item is disabled. */
  disabled: boolean;
};

/** What the content slot hands render functions: the rows to draw inside UI SDK's `MenuContent`. */
export type ConnectorsContentState = {
  rows: ConnectorsRow[];
  /** Whether `onToolsChange` is set; without it, the switches are disabled. */
  canToggle: boolean;
};

/** What the trigger slot hands UI SDK's `MenuTrigger`, with the count of tools on that it shows. */
export type ConnectorsTriggerState = MenuTriggerState & { count: number };

export type ConnectorsState = MenuBaseState & {
  /** The host's `connectors` as passed, icons included. */
  connectors: Connector<unknown>[];
  /** Whether `onToolsChange` is set. */
  canToggle: boolean;
  /** Whether `onSignIn` is set. */
  canSignIn: boolean;
  /** How many tools are on across every connected connector, which the agent snapshot shows. */
  enabledTools: number;
};

export type ConnectorsApi = MenuBaseApi & {
  /**
   * Turns a connector's tool on or off by their ids, or flips it without `enabled`. Offered only while `onToolsChange`
   * is set and the menu is enabled. Returns `false` for an unknown connector or tool, one that isn't connected, no
   * change, or a change the owner cancelled.
   */
  readonly setTool: ((connector: string, tool: string, enabled?: boolean) => boolean) | undefined;
  /** Turns every tool of a connector on or off, as "All tools" does, with the same rules as `setTool`. */
  readonly setConnector: ((connector: string, enabled: boolean) => boolean) | undefined;
  /** Calls `onSignIn` for a connector that needs it. Offered only while `onSignIn` is set and the menu is enabled. */
  readonly signIn: ((connector: string) => boolean) | undefined;
  /** The connectors, for the agent's items. */
  getConnectors: () => Connector<unknown>[];
  /** The content slot's state, memoized. */
  contentState: (state: ConnectorsState) => ConnectorsContentState;
  /** The trigger slot's state, memoized. */
  triggerState: (state: ConnectorsState) => ConnectorsTriggerState;
};

type ConnectorsSlots = Omit<MenuBaseSlots<ConnectorsState, ConnectorsApi>, "trigger" | "content"> & {
  trigger: SlotDefinition<ConnectorsState, ConnectorsApi, BaseSlotProps, ConnectorsTriggerState>;
  content: SlotDefinition<ConnectorsState, ConnectorsApi, BaseSlotProps, ConnectorsContentState>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ConnectorsPrimitive = ReturnType<
  typeof definePrimitive<ConnectorsOptions, ConnectorsState, ConnectorsApi, ConnectorsSlots>
>;

const NO_CONNECTORS: Connector<unknown>[] = [];

// Menu values are attributes on Web Components, so ids go in as JSON, which any id survives.
const encode = (...parts: string[]) => JSON.stringify(parts);
const decode = (value: string): string[] => {
  try {
    const parts: unknown = JSON.parse(value);
    return Array.isArray(parts) ? parts : [];
  } catch {
    return [];
  }
};

const STATUS_WORDS = {
  connected: "",
  connecting: "Connecting",
  "needs-auth": "Sign in",
  error: "Failed",
} as const;

const rowOf = (connector: Connector<unknown>, canSignIn: boolean): ConnectorsRow => {
  const connected = connector.status === "connected";
  const tools = (connected ? (connector.tools ?? []) : []).map((tool) => ({
    id: tool.id,
    name: tool.name,
    description: tool.description,
    enabled: tool.enabled,
    value: encode("tool", connector.id, tool.id),
  }));
  const enabled = tools.filter((tool) => tool.enabled).length;
  const submenu = tools.length > 0;
  return {
    id: connector.id,
    name: connector.name,
    icon: connector.icon,
    status: connector.status,
    error: connector.status === "error" ? connector.error : undefined,
    tools,
    allEnabled: enabled === tools.length,
    submenu,
    value: encode(submenu ? "all" : "sign-in", connector.id),
    meta: connected
      ? submenu
        ? `${enabled} of ${tools.length}`
        : "No tools"
      : STATUS_WORDS[connector.status],
    metaLabel: submenu ? `${enabled} of ${tools.length} tools on` : undefined,
    disabled: !submenu && !(connector.status === "needs-auth" && canSignIn),
  };
};

// Cached per `connectors` array, one cache for each `canSignIn`, so equal options keep one array.
const signable = new WeakMap<Connector<unknown>[], ConnectorsRow[]>();
const unsignable = new WeakMap<Connector<unknown>[], ConnectorsRow[]>();
const rowsOf = (connectors: Connector<unknown>[], canSignIn: boolean) =>
  cached(canSignIn ? signable : unsignable, connectors, () =>
    connectors.map((connector) => rowOf(connector, canSignIn)),
  );

const toolsOn = (rows: ConnectorsRow[]) =>
  rows.reduce((sum, row) => sum + row.tools.filter((tool) => tool.enabled).length, 0);

const toData = (rows: ConnectorsRow[], canToggle: boolean): MenuData =>
  rows.map((row) =>
    row.submenu
      ? {
          type: "submenu" as const,
          label: row.name,
          items: [row.value, ...row.tools.map((tool) => tool.value)].map((value, index) => ({
            type: "checkbox" as const,
            value,
            label: index === 0 ? "All tools" : (row.tools[index - 1]?.name ?? ""),
            disabled: !canToggle,
          })),
        }
      : { value: row.value, label: row.name, disabled: row.disabled },
  );

const own = (options: ConnectorsOptions) => {
  const connectors = options.connectors ?? NO_CONNECTORS;
  const canSignIn = typeof options.onSignIn === "function";
  return {
    connectors,
    canToggle: typeof options.onToolsChange === "function",
    canSignIn,
    enabledTools: toolsOn(rowsOf(connectors, canSignIn)),
  };
};

/** The change a toggle asks for, or `undefined` for an unknown, disconnected or unchanged one. */
const changeOf = (
  connectors: Connector<unknown>[],
  connectorId: string,
  toolId: string | undefined,
  enabled: boolean | undefined,
): ConnectorsToolsChange | undefined => {
  const connector = connectors.find((each) => each.id === connectorId);
  const tools = connector?.status === "connected" ? (connector.tools ?? []) : [];
  if (toolId !== undefined) {
    const tool = tools.find((each) => each.id === toolId);
    if (!tool) return undefined;
    const next = enabled ?? !tool.enabled;
    return next === tool.enabled ? undefined : { connector: connectorId, tools: [tool.id], enabled: next };
  }
  const next = enabled ?? true;
  const changing = tools.filter((tool) => tool.enabled !== next).map((tool) => tool.id);
  return changing.length > 0 ? { connector: connectorId, tools: changing, enabled: next } : undefined;
};

const base = menuBase<ConnectorsOptions>({
  sharedTrigger: "trigger",
  kind: "connectors",
  label: "Connectors",
  toData: (options) => {
    const { connectors, canToggle, canSignIn } = own(options);
    return toData(rowsOf(connectors, canSignIn), canToggle);
  },
  onChecked: (value, checked, { source, event, cancel }, context) => {
    const options = context.options();
    const [kind, connector = "", tool] = decode(value);
    const change = changeOf(
      options.connectors ?? NO_CONNECTORS,
      connector,
      kind === "tool" ? tool : undefined,
      checked,
    );
    // The host owns `enabled`: the switch moves only when the host passes the new connectors back.
    if (
      !change ||
      typeof options.onToolsChange !== "function" ||
      dispatch(context, "onToolsChange", change, { reason: "item-press", source, ...(event && { event }) })
    )
      cancel();
  },
  onAction: (value, { event, source }, context) => {
    const [kind, connector] = decode(value);
    if (kind === "sign-in" && connector !== undefined)
      dispatch(context, "onSignIn", connector, { reason: "item-press", source, ...(event && { event }) });
  },
});

export const connectorsPrimitive: ConnectorsPrimitive = definePrimitive<
  ConnectorsOptions,
  ConnectorsState,
  ConnectorsApi,
  ConnectorsSlots
>({
  name: "kind-connectors",
  options: { ...base.options, connectors: "value", onToolsChange: "callback", onSignIn: "callback" },
  state: (options) => ({ ...base.state(options), ...own(options) }),
  sync: (options) => ({ ...base.sync(options), ...own(options) }),
  controlled: [...base.controlled, "enabledTools"] as ("open" | "enabledTools")[],
  api: (context) => {
    const { store } = context;
    const menu = base.api(context);
    const toggle = (connector: string, tool: string | undefined, enabled: boolean | undefined) => {
      const change = changeOf(store.get().connectors, connector, tool, enabled);
      return !!change && !dispatch(context, "onToolsChange", change, { reason: "imperative" });
    };
    const offered = (able: boolean) => able && !store.get().disabled;
    const content = memo(
      (connectors: Connector<unknown>[], canToggle: boolean, canSignIn: boolean): ConnectorsContentState => ({
        rows: rowsOf(connectors, canSignIn),
        canToggle,
      }),
    );
    const trigger = memo(
      (shared: MenuTriggerState, label: string, count: number): ConnectorsTriggerState => ({
        ...shared,
        "aria-label": `${label}, ${count} ${count === 1 ? "tool" : "tools"} on`,
        count,
      }),
    );
    return {
      controller: menu.controller,
      isOpen: menu.isOpen,
      setOpen: menu.setOpen,
      get open() {
        return menu.open;
      },
      get close() {
        return menu.close;
      },
      getItems: menu.getItems,
      partState: menu.partState,
      composedEvents: menu.composedEvents,
      get setTool() {
        return offered(store.get().canToggle)
          ? (connector: string, tool: string, enabled?: boolean) => toggle(connector, tool, enabled)
          : undefined;
      },
      get setConnector() {
        return offered(store.get().canToggle)
          ? (connector: string, enabled: boolean) => toggle(connector, undefined, enabled)
          : undefined;
      },
      get signIn() {
        return offered(store.get().canSignIn)
          ? (connector: string) =>
              store.get().connectors.some((each) => each.id === connector && each.status === "needs-auth") &&
              !dispatch(context, "onSignIn", connector, { reason: "imperative" })
          : undefined;
      },
      getConnectors: () => store.get().connectors,
      contentState: (state) => content(state.connectors, state.canToggle, state.canSignIn),
      triggerState: (state) => trigger(menu.partState.trigger(state), state.label, state.enabledTools),
    };
  },
  slots: (slot) => {
    const slots = base.slots(slot);
    return {
      ...slots,
      trigger: slot<BaseSlotProps, ConnectorsTriggerState>({
        ...slots.trigger,
        state: (state, { api }) => api.triggerState(state),
      }),
      content: slot<BaseSlotProps, ConnectorsContentState>({
        ...slots.content,
        state: (state, { api }) => api.contentState(state),
      }),
    };
  },
  // The bridge checks every action's first argument against one list: the connectors' ids.
  agent: {
    ...base.agent,
    actions: [...base.agent.actions, "setTool", "setConnector", "signIn"],
    items: (api: ConnectorsApi) =>
      api.getConnectors().map((connector) => ({ value: connector.id, label: connector.name })),
  },
});
