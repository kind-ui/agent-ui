import {
  createFocusRecovery,
  createVirtualizer,
  css,
  type SlotDefinition,
  type VirtualItem,
} from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import type { StepStatus } from "../../types/index.js";
import { definePrimitive } from "../define-primitive.js";
import { type ScrollViewportProps, scrollTabIndex, scrollViewportProps } from "../scroll-viewport.js";

/** One subagent in the host's run history. */
export interface SubagentPanelItem {
  /** A stable id unique within the panel. */
  id: string;
  title: string;
  status: StepStatus;
  model?: string;
  effort?: string;
  workspace?: string;
  durationSeconds?: number;
  /** The latest progress, shown as plain text until a result arrives. */
  progress?: string;
  /** A short result preview, shown as plain text. */
  result?: string;
}

export interface SubagentPanelOptions {
  /** Every subagent, in the order it should appear. */
  items?: readonly SubagentPanelItem[];
  /** The accessible name of the list. @default "Subagents" */
  label?: string;
}

type State = {
  items: readonly SubagentPanelItem[];
  label: string;
  rows: readonly VirtualItem[];
  visible: readonly SubagentPanelItem[];
  size: number;
};

type Api = {
  connect: (el: HTMLElement) => () => void;
  reveal: (id: string, align: "center" | "end") => void;
  focusRow: (id: string | undefined) => void;
  recovery: ReturnType<typeof createFocusRecovery>;
};

type Slot<
  Props extends object = BaseSlotProps,
  Public extends object = Record<never, never>,
> = SlotDefinition<State, Api, Props, Public>;
type RowProps = BaseSlotProps & { value: string };
type VisibleItems = { items: readonly SubagentPanelItem[] };
type Slots = {
  root: Slot;
  viewport: Slot<ScrollViewportProps & BaseSlotProps>;
  list: Slot<BaseSlotProps, VisibleItems>;
  row: Slot<RowProps>;
  empty: Slot;
};

const ROW_HEIGHT = 40;
const FIRST_ROWS = 8;
const EMPTY: readonly SubagentPanelItem[] = [];
const initialRows = (items: readonly SubagentPanelItem[]) =>
  items.slice(0, FIRST_ROWS).map(({ id }, index) => ({
    key: id,
    index,
    start: index * ROW_HEIGHT,
    size: ROW_HEIGHT,
  }));
const visibleItems = (items: readonly SubagentPanelItem[], rows: readonly VirtualItem[]) =>
  rows.flatMap(({ index }) => {
    const item = items[index];
    return item ? [item] : [];
  });

export const subagentPanelPrimitive: ReturnType<
  typeof definePrimitive<SubagentPanelOptions, State, Api, Slots>
> = definePrimitive<SubagentPanelOptions, State, Api, Slots>({
  name: "kind-subagent-panel",
  options: { items: "value", label: "string" },
  state: ({ items = EMPTY, label = "Subagents" }) => {
    const rows = initialRows(items);
    return { items, label, rows, visible: visibleItems(items, rows), size: items.length * ROW_HEIGHT };
  },
  api: (context) => {
    const { store } = context;
    let { items, label } = store.get();
    let connected = false;
    let focused: string | undefined;
    const virtual = createVirtualizer({
      count: () => items.length,
      key: (index) => items[index]?.id ?? String(index),
      estimate: () => ROW_HEIGHT,
      keep: () => {
        if (focused === undefined) return [];
        const index = items.findIndex(({ id }) => id === focused);
        return index < 0 ? [] : [index];
      },
    });
    const update = () => {
      const rows = connected ? virtual.items() : initialRows(items);
      const size = connected ? virtual.size() : items.length * ROW_HEIGHT;
      const before = store.get();
      const visible =
        before.items === items && before.rows === rows ? before.visible : visibleItems(items, rows);
      store.set({ items, label, rows, visible, size });
    };
    context.onDestroy(virtual.subscribe(update));
    context.onOptions(({ items: nextItems = EMPTY, label: nextLabel = "Subagents" }) => {
      label = nextLabel;
      if (items === nextItems) {
        if (label !== store.get().label) store.set({ label });
        return;
      }
      items = nextItems;
      if (connected) virtual.refresh();
      update();
    });
    return {
      reveal: (id, align) => {
        const index = items.findIndex((item) => item.id === id);
        if (index >= 0) virtual.scrollToIndex(index, { align, behavior: "instant" });
      },
      connect: (el) => {
        connected = true;
        const disconnect = virtual.connect(el);
        update();
        return () => {
          connected = false;
          disconnect();
        };
      },
      focusRow: (id) => {
        focused = id;
      },
      recovery: createFocusRecovery({ fallback: () => context.element("viewport") }),
    };
  },
  slots: (slot) => ({
    root: slot({}),
    viewport: slot<ScrollViewportProps>({
      props: scrollViewportProps,
      role: "region",
      focus: "tab-stop",
      attrs: (state, { props }) => ({ tabindex: scrollTabIndex(props), "aria-label": state.label }),
      bind: (el, { api }) => api.connect(el),
    }),
    list: slot<BaseSlotProps, VisibleItems>({
      role: "list",
      present: (state) => state.items.length > 0,
      state: ({ visible }) => ({ items: visible }),
      attrs: (state) => ({
        "aria-label": state.label,
        style: css({
          "--kind-subagent-panel-size": `${state.size}px`,
          "--kind-subagent-row": `${ROW_HEIGHT}px`,
        }),
      }),
    }),
    row: slot<RowProps>({
      role: "listitem",
      props: { value: "string" },
      attrs: (state, { key }) => {
        const row = state.rows.find((item) => item.key === key);
        return {
          "aria-setsize": String(state.items.length),
          "aria-posinset": row ? String(row.index + 1) : undefined,
          style: css({ "--kind-subagent-row-start": row ? `${row.start}px` : undefined }),
        };
      },
      on: {
        focusin: (_event, { api, key }) => api.focusRow(key),
        focusout: (event, { api, el }) => {
          const next = (event as FocusEvent).relatedTarget;
          if (!(next instanceof Node && el?.contains(next))) api.focusRow(undefined);
        },
      },
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    empty: slot({ present: (state) => state.items.length === 0 }),
  }),
});
