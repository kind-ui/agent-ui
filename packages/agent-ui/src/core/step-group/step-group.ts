import {
  announce,
  createFocusRecovery,
  createVirtualizer,
  css,
  hiddenAttrs,
  type SlotDefinition,
  type VirtualItem,
} from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import type { StepGroupItem, StepStatus } from "../../types/index.js";
import { aggregateStatus } from "../aggregate.js";
import { definePrimitive } from "../define-primitive.js";
import { bindStepPanel, type StepApi, type StepOptions, type StepState, stepBase } from "../step/base.js";
import { plainText } from "../words.js";
import {
  isFinished,
  type StepGroupKinds,
  type StepGroupTitleStyle,
  stepGroupFinished,
  stepGroupMeta,
  stepGroupTitle,
} from "./title.js";

export type StepGroupOptions = StepOptions & {
  /** The steps inside, in order, since core can't read the host's rows. Their statuses give the group's status. */
  items?: StepGroupItem[];
  /** How each kind of step reads, keyed by an item's `kind`: `{ read: { live: "Reading", done: "Read", one: "file", many: "files" } }`. */
  kinds?: StepGroupKinds;
  /**
   * How many kinds the title names before "and N other steps".
   * @default 2
   */
  maxClauses?: number;
  /**
   * With fewer items, the steps show flat, without the group's row.
   * @default 3
   */
  minItems?: number;
  /** The live step's words while steps run, like "Running `npm test`". Defaults to the running item's kind and target. */
  current?: string;
  /**
   * How the group reads once finished: `"work"` says what was done ("Read 3 files and ran `npm test`"), `"time"` how
   * long it took, with the steps counted in the meta ("Worked for 2 min", "14 steps"), for a run of steps folded into
   * one row. While steps run, either reads the live step.
   * @default "work"
   */
  titleStyle?: StepGroupTitleStyle;
  /**
   * The ids of the elements that hold the steps, space-separated, when you render them outside the group, like rows
   * of your own virtualized list. The trigger then controls them (`aria-controls`) and the group renders no content
   * of its own: show or hide the rows from `open`.
   */
  controls?: string;
  /** Render only visible items with the viewport, rows and row parts. Read when the group mounts. @default false */
  virtualize?: boolean;
  /** Called when the virtual window changes. */
  onRowsChange?: (rows: readonly VirtualItem[]) => void;
};

export type StepGroupState = StepState & {
  /** The `label`, else the work in words: the live step while running, what was done once finished. Code is in backticks. */
  title: string;
  /** "3 of 5", "1 waiting", "Waiting for approval", "1 failed · 41 sec", "Stopped after 41 sec" or the duration. */
  meta: string;
  /** The trigger's name: the title and the meta, as a sentence. */
  name: string;
  /** Whether there are too few items to group, so the steps show flat. */
  flat: boolean;
  /** The `controls` option: the ids of the host's elements that hold the steps, else `undefined`. */
  controls: string | undefined;
  items: StepGroupItem[];
  virtualize: boolean;
  virtualRows: readonly VirtualItem[];
  virtualSize: number;
  virtualMeasured: boolean;
};

export type StepGroupApi = StepApi & {
  /** Folds the group a second after it finishes, once nothing inside has focus or a selection. Bound by the root. */
  bindFold: () => () => void;
  getRows: () => readonly VirtualItem[];
  bindViewport: (el: HTMLElement) => () => void;
  bindRow: (el: HTMLElement, key: string) => () => void;
  rowRecovery: ReturnType<typeof createFocusRecovery>;
  noteFocus: (event: FocusEvent, el: HTMLElement) => void;
};

type RowProps = BaseSlotProps & { value: string };

type Slot<
  Public extends object = Record<never, never>,
  Props extends BaseSlotProps = BaseSlotProps,
> = SlotDefinition<StepGroupState, StepGroupApi, Props, Public>;

type StepGroupSlots = {
  root: Slot;
  trigger: Slot;
  icon: Slot;
  title: Slot<{ title: string }>;
  meta: Slot<{ meta: string }>;
  content: Slot;
  children: Slot;
  viewport: Slot;
  rows: Slot<{ rows: readonly VirtualItem[] }>;
  row: Slot<Record<never, never>, RowProps>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type StepGroupPrimitive = ReturnType<
  typeof definePrimitive<StepGroupOptions, StepGroupState, StepGroupApi, StepGroupSlots>
>;

const NO_ITEMS: StepGroupItem[] = [];
const FOLD_AFTER = 1000;
const TOGETHER = 300;
const ROW_HEIGHT = 32;
const FIRST_ROWS = 8;

const firstRows = (items: readonly StepGroupItem[]): VirtualItem[] =>
  items.slice(0, FIRST_ROWS).map(({ id: key }, index) => ({
    key,
    index,
    start: index * ROW_HEIGHT,
    size: ROW_HEIGHT,
  }));

const statusOf = (options: StepGroupOptions) =>
  aggregateStatus((options.items ?? NO_ITEMS).map((item) => item.status));

const base = stepBase<StepGroupState, StepGroupApi, StepGroupOptions>({
  kind: "step-group",
  status: statusOf,
  // The group's outcomes are read as one sentence of the steps that finished, below; a waiting step says so itself.
  announcement: () => undefined,
  // A closed group never hides a waiting step, even after a person closed it; folding waits (`bindFold`).
  nextOpen: ({ status, open, userToggled, autoOpen }) => {
    if (autoOpen === "never") return open;
    if (status === "awaiting-input") return true;
    return status === "running" && !userToggled ? true : open;
  },
});

const words = (options: StepGroupOptions, status: StepStatus, open: boolean) => {
  const items = options.items ?? NO_ITEMS;
  const title =
    options.label ??
    stepGroupTitle({
      status,
      items,
      kinds: options.kinds,
      maxClauses: options.maxClauses,
      current: options.current,
      titleStyle: options.titleStyle,
      durationSeconds: options.durationSeconds,
    });
  const meta = stepGroupMeta({
    status,
    items,
    open,
    durationSeconds: options.durationSeconds,
    titleStyle: options.titleStyle,
  });
  return {
    title,
    meta,
    name: meta ? `${plainText(title)}, ${meta.split(" · ").join(", ")}` : plainText(title),
  };
};

const presentation = (options: StepGroupOptions) => ({
  items: options.items ?? NO_ITEMS,
  controls: options.controls?.trim() || undefined,
  flat: (options.items ?? NO_ITEMS).length < (options.minItems ?? 3),
});

export const stepGroupPrimitive: StepGroupPrimitive = definePrimitive<
  StepGroupOptions,
  StepGroupState,
  StepGroupApi,
  StepGroupSlots
>({
  name: "kind-step-group",
  ...base,
  options: {
    ...base.options,
    items: "value",
    kinds: "value",
    maxClauses: "number",
    minItems: "number",
    current: "string",
    titleStyle: "string",
    controls: "string",
    virtualize: "boolean",
    onRowsChange: "callback",
  },
  state: (options) => {
    const state = base.state(options);
    const view = presentation(options);
    const virtualize = options.virtualize === true;
    return {
      ...state,
      ...view,
      ...words(options, state.status, state.open),
      virtualize,
      virtualRows: virtualize ? firstRows(view.items) : [],
      virtualSize: virtualize ? view.items.length * ROW_HEIGHT : 0,
      virtualMeasured: false,
    };
  },
  sync: (options) => ({ ...base.sync(options), ...presentation(options) }),
  api: (context) => {
    const { store } = context;
    const stepApi = base.api(context);
    const { virtualize } = store.get();
    let prevItems = store.get().items;
    let keys = new Map(virtualize ? prevItems.map(({ id }, index) => [id, index]) : []);
    let focused: string | undefined;
    let viewport: HTMLElement | undefined;
    let destroyed = false;
    const recovery = createFocusRecovery({ fallback: () => viewport });
    const virtual = createVirtualizer({
      count: () => store.get().items.length,
      key: (index) => store.get().items[index]?.id ?? String(index),
      estimate: () => ROW_HEIGHT,
      overscan: 4,
      keep: () => {
        const index = focused === undefined ? undefined : keys.get(focused);
        return index === undefined ? [] : [index];
      },
    });
    const publish = () => {
      if (destroyed) return;
      const items = store.get().items;
      const measured = viewport !== undefined;
      const rows = measured ? virtual.items() : firstRows(items);
      const size = measured ? virtual.size() : items.length * ROW_HEIGHT;
      const state = store.get();
      const sameRows =
        rows === state.virtualRows ||
        (!measured &&
          !state.virtualMeasured &&
          rows.length === state.virtualRows.length &&
          rows.every(({ key }, index) => key === state.virtualRows[index]?.key));
      if (sameRows && size === state.virtualSize && measured === state.virtualMeasured) return;
      store.set({ virtualRows: rows, virtualSize: size, virtualMeasured: measured });
      context.options().onRowsChange?.(rows);
    };
    const unsubscribe = virtualize ? virtual.subscribe(publish) : undefined;
    // Web hosts can only set `items` once the element exists, so steps in the first frame don't announce.
    let mounting = true;
    let together: StepGroupItem[] = [];
    let togetherTimer: ReturnType<typeof setTimeout> | undefined;
    let foldTimer: ReturnType<typeof setTimeout> | undefined;

    // The words follow the open state ("1 waiting" open, "Waiting for approval" folded), so they're kept in step.
    let wordStatus: StepStatus | undefined;
    let wordOpen: boolean | undefined;
    const reword = (force = false) => {
      const { status, open, title, meta } = store.get();
      if (!force && wordStatus === status && wordOpen === open) return;
      wordStatus = status;
      wordOpen = open;
      const next = words(context.options(), status, open);
      if (next.title !== title || next.meta !== meta) store.set(next);
    };
    store.subscribe(() => reword());
    context.onOptions(() => queueMicrotask(() => reword(true)));

    // The steps are the content part's, or the host's elements that `controls` names.
    const stepElements = () => {
      const { controls } = store.get();
      if (!controls) return [context.element("content")].filter((el) => el !== undefined);
      const root = context.element("root")?.getRootNode() as Document | ShadowRoot | undefined;
      return controls
        .split(/\s+/)
        .map((id) => root?.getElementById(id))
        .filter((el): el is HTMLElement => el instanceof HTMLElement);
    };
    const reading = () => {
      const elements = stepElements();
      const doc = elements[0]?.ownerDocument;
      if (!doc) return false;
      const active = doc.activeElement;
      const selection = doc.getSelection();
      return elements.some(
        (el) =>
          (active !== null && el.contains(active)) ||
          (selection !== null && !selection.isCollapsed && el.contains(selection.anchorNode)),
      );
    };
    const fold = () => {
      clearTimeout(foldTimer);
      foldTimer = setTimeout(() => {
        const { status, open, userToggled } = store.get();
        if (!open || userToggled || !isFinished(status)) return;
        if (reading()) fold();
        else stepApi.setOpen(false, { reason: "auto" });
      }, FOLD_AFTER);
    };

    const announceTogether = () => {
      const { status } = store.get();
      // One step finishing while others run is read by its own row; several, or the last, are read together.
      if (together.length > 1 || isFinished(status)) {
        announce(stepGroupFinished(together, context.options().kinds), { priority: "polite" });
      }
      together = [];
    };

    let prevStatus = store.get().status;
    context.onOptions((options, synced) => {
      const items = options.items ?? NO_ITEMS;
      if (items !== prevItems) {
        const before = new Map(prevItems.map((item) => [item.id, item.status]));
        prevItems = items;
        if (virtualize) {
          keys = new Map(items.map(({ id }, index) => [id, index]));
          queueMicrotask(() => {
            if (viewport) virtual.refresh();
            publish();
          });
        }
        const finished = items.filter(
          (item) => isFinished(item.status) && item.status !== (before.get(item.id) ?? "pending"),
        );
        if (!mounting && finished.length) {
          together = [
            ...together.filter((item) => !finished.some((each) => each.id === item.id)),
            ...finished,
          ];
          clearTimeout(togetherTimer);
          togetherTimer = setTimeout(announceTogether, TOGETHER);
        }
      }
      const status = synced?.status ?? prevStatus;
      if (status !== prevStatus) {
        prevStatus = status;
        if (isFinished(status) && !store.get().userToggled) fold();
        else clearTimeout(foldTimer);
      }
    });

    context.onDestroy(() => {
      destroyed = true;
      unsubscribe?.();
      clearTimeout(foldTimer);
      clearTimeout(togetherTimer);
    });

    return {
      ...stepApi,
      getRows: () => store.get().virtualRows,
      rowRecovery: recovery,
      bindViewport: (el) => {
        viewport = el;
        const disconnect = virtual.connect(el);
        publish();
        return () => {
          viewport = undefined;
          focused = undefined;
          disconnect();
        };
      },
      noteFocus: (event, el) => {
        const node = event.type === "focusin" ? event.target : event.relatedTarget;
        if (node instanceof Element) {
          const row = node.closest("[data-slot=kind-step-group-row]");
          if (row?.closest("[data-slot=kind-step-group-viewport]") === el) {
            focused = row.getAttribute("data-row-key") ?? undefined;
            return;
          }
        }
        focused = undefined;
      },
      bindRow: (el, key) => {
        let measured: number | undefined;
        let unmeasure: (() => void) | undefined;
        const measure = () => {
          const index = keys.get(key);
          if (index === measured) return;
          measured = index;
          unmeasure?.();
          unmeasure = index === undefined ? undefined : virtual.measure(index, el);
        };
        measure();
        const unsubscribe = store.subscribe(measure);
        return () => {
          unsubscribe();
          unmeasure?.();
        };
      },
      bindFold: () => {
        const frame = requestAnimationFrame(() => {
          mounting = false;
        });
        return () => cancelAnimationFrame(frame);
      },
    };
  },
  slots: (slot) => {
    const { root, trigger, icon, title, meta, content, children } = base.slots(slot);
    return {
      root: slot({
        ...root,
        attrs: (state, part) => ({
          ...root.attrs?.(state, part),
          // Flat, the title isn't shown, so the group names itself: people and agents still read what it did.
          "aria-labelledby": state.flat ? undefined : `${part.id}-title`,
          "aria-label": state.flat ? state.name : undefined,
          "data-flat": state.flat ? "" : undefined,
        }),
        bind: (el, part) => {
          const release = root.bind?.(el, part);
          const unbind = part.api.bindFold();
          return () => {
            release?.();
            unbind();
          };
        },
      }),
      trigger: slot({
        ...trigger,
        present: (state) => !state.flat,
        attrs: (state, part) => ({
          ...trigger.attrs?.(state, part),
          "aria-label": state.name,
          ...(state.controls ? { "aria-controls": state.controls } : {}),
        }),
      }),
      icon,
      title: slot<BaseSlotProps, { title: string }>({ ...title, state: (state) => ({ title: state.title }) }),
      meta: slot<BaseSlotProps, { meta: string }>({
        ...meta,
        present: (state) => state.stalled || state.meta !== "",
        state: (state) => ({ meta: state.meta }),
      }),
      content: slot({
        ...content,
        present: (state) => !state.controls,
        attrs: (state, part) => ({
          ...content.attrs?.(state, part),
          // Rows inside mark only what needs a person: a complete step's mark is a quiet dot (`status-mark.css`).
          "data-quiet-complete": "",
          ...hiddenAttrs(state.open || state.exiting || state.flat, true),
        }),
        bind: (el, { api, store }) =>
          bindStepPanel(el, {
            isOpen: () => store.get().open || store.get().flat,
            isExiting: () => store.get().exiting,
            motion: () => store.get().motion,
            reveal: (event) => api.setOpen(true, { reason: "find-in-page", event }),
            trigger: api.trigger,
            subscribe: store.subscribe,
            exited: () => store.set({ exiting: false }),
          }),
      }),
      children,
      viewport: slot({
        present: (state) => state.virtualize,
        role: "region",
        focus: "tab-stop",
        attrs: () => ({ "aria-label": "Work items", tabindex: "0" }),
        on: {
          focusin: (event, { api, el }) => el && api.noteFocus(event as FocusEvent, el),
          focusout: (event, { api, el }) => el && api.noteFocus(event as FocusEvent, el),
        },
        bind: (el, { api }) => api.bindViewport(el),
      }),
      rows: slot<BaseSlotProps, { rows: readonly VirtualItem[] }>({
        role: "list",
        state: (state) => ({ rows: state.virtualRows }),
        attrs: (state) => ({
          "data-measured": state.virtualMeasured ? "" : undefined,
          style: css({ "--kind-step-group-size": `${state.virtualSize}px` }),
        }),
      }),
      row: slot<RowProps>({
        props: { value: "string" },
        role: "listitem",
        attrs: (state, { props }) => {
          const row = state.virtualRows.find(({ key }) => key === props.value);
          return {
            "data-row-key": props.value,
            "aria-setsize": `${state.items.length}`,
            "aria-posinset": row ? `${row.index + 1}` : undefined,
            style: css({ "--kind-step-group-row-start": `${row?.start ?? 0}px` }),
          };
        },
        bind: (el, part) => {
          const unmeasure = part.api.bindRow(el, part.props.value);
          const unbind = part.api.rowRecovery.bind(el, part);
          return () => {
            unmeasure();
            unbind();
          };
        },
      }),
    };
  },
  agent: { actions: ["expand", "collapse"] },
});
