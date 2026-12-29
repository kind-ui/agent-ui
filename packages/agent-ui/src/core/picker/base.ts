import {
  type ChangeDetails,
  createChange,
  createPopup,
  css,
  dispatch,
  type PopupContentProps,
  type PopupContentState,
  type PopupPartState,
  type PopupState,
  type PopupTriggerProps,
  type PopupTriggerState,
  type PrimitiveContext,
  popupBackdrop,
  popupContent,
  popupState,
  popupTrigger,
  popupViewport,
  type SlotDefinition,
  type SlotFactory,
  type VirtualItem,
} from "@ui-sdk/core";
import type { AsyncOptionsStatus } from "@ui-sdk/core/async-options";
import {
  type CommandActionDetails,
  type CommandController,
  type CommandPagesChangeReason,
  type CommandQueryChangeReason,
  type CommandValueChangeDetails,
  createCommandController,
} from "@ui-sdk/core/command";
import { type DialogOpenChangeReason, dialogPreset } from "@ui-sdk/core/dialog";
import { type PopoverOpenChangeReason, popoverPreset } from "@ui-sdk/core/popover";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { ariaKeyshortcuts, formatShortcut } from "@ui-sdk/core/shortcuts";
import { type MatchSegment, matchRanges, matchSegments } from "@ui-sdk/core/text-match";
import type { PickerAction, PickerItem } from "../../types/index.js";
import { type ComposedHandler, hearComposed } from "../composed-events.js";
import { memo } from "../memo.js";
import type { Label, Translate } from "../messages.js";
import type { MotionMode } from "../motion/index.js";
import { withAutoPresentation } from "../presentation.js";
import type { PickerMessages } from "./messages.js";
import {
  itemKey,
  keyKind,
  keyValue,
  type PickerPage,
  type PickerRow,
  pickerLeaves,
  pickerPages,
  pickerVirtualizes,
  type SelectionDescriptions,
} from "./pages.js";
import type { PickerVirtualState, pickerVirtual } from "./virtual.js";

/** `"item-press"`: a person chose a row. `"imperative"`: an `api` call, like an agent's `setValue` or `run`. */
export type PickerValueChangeReason = "item-press" | "imperative";

/**
 * Why the list opened or closed: UI SDK Popover's reasons (Dialog's, for a picker whose list is a dialog), and
 * `"item-press"` when a choice closed it.
 */
export type PickerOpenChangeReason = PopoverOpenChangeReason | DialogOpenChangeReason | "item-press";

/** `"sheet"` slides the list up from the bottom of the screen; `"auto"` does that on small touch screens. */
export type PickerPresentation = "auto" | "popover" | "sheet";

export type PickerValue = string | string[];
export type PickerSelectionMessages = {
  selectionCount: Label<{ count: number }>;
  selected: Label;
  notSelected: Label;
};

export const latestPickerValue = (value: PickerValue | null) =>
  Array.isArray(value) ? (value.at(-1) ?? null) : value;

const copyValue = <Value extends PickerValue | null>(value: Value): Value =>
  Array.isArray(value) ? (value.slice() as Value) : value;

export type PickerBaseOptions<Value extends PickerValue = string> = {
  /**
   * Footer rows after the items, like "More models", in one group the arrow keys reach. Shown on the first page. Each
   * `id` differs from every item's `value`, since agents name both alike.
   * @default []
   */
  actions?: PickerAction<unknown>[];
  /**
   * Names the trigger, with the chosen item's label after it, and the search field.
   * @default "Choose"
   */
  label?: string;
  /**
   * Shown in the empty search field.
   * @default "Search…"
   */
  placeholder?: string;
  /**
   * Shown while nothing matches the search.
   * @default "No matches"
   */
  emptyText?: string;
  /**
   * Names the row that goes back from a page.
   * @default "Back"
   */
  backLabel?: string;
  /** The chosen item's `value`. Passing it controls it: change it in `onValueChange`. */
  value?: Value | null;
  /**
   * The chosen item's `value` at first, when `value` isn't passed.
   * @default null
   */
  defaultValue?: Value | null;
  /** Called when a person or `setValue` chooses an item, with why. */
  onValueChange?: (value: Value, details: ChangeDetails<PickerValueChangeReason>) => void;
  /** Called when a person or `run` runs one of the `actions`, by its `id`. Cancel it to keep the list open. */
  onAction?: ((id: string, details: ChangeDetails<PickerValueChangeReason>) => void) | undefined;
  /** Whether the list is open. Passing it controls it: change it in `onOpenChange`. */
  open?: boolean;
  /**
   * Whether the list is open at first, when `open` isn't passed.
   * @default false
   */
  defaultOpen?: boolean;
  /** Called when the list opens or closes, with what caused it. */
  onOpenChange?: (open: boolean, details: ChangeDetails<PickerOpenChangeReason>) => void;
  /**
   * How the list presents. `"auto"` is a bottom sheet on small touch screens and a popover elsewhere.
   * @default "auto"
   */
  presentation?: PickerPresentation;
  /**
   * Whether the trigger can't open the list.
   * @default false
   */
  disabled?: boolean;
  /**
   * How the list opens and closes. `"auto"` follows `prefers-reduced-motion`.
   * @default "auto"
   */
  motion?: MotionMode;
  /**
   * Whether choosing a row or running an action closes the list. An item's or action's own `closeOnSelect` wins, so a
   * toggle can keep the list open while other rows close it.
   * @default true
   */
  closeOnSelect?: boolean;
  /**
   * The highlighted item's `value`, which Enter chooses. Passing it controls the highlight: change it in
   * `onHighlightChange`. `null` highlights nothing.
   */
  highlight?: string | null;
  /**
   * Called when the highlight moves: the arrow keys, the pointer, typing or a page change. Gets the item's `value`, or
   * `null` while a footer action, the way back or nothing is highlighted.
   */
  onHighlightChange?: ((value: string | null, details: CommandValueChangeDetails) => void) | undefined;
  /**
   * Whether the first row is highlighted while nothing else is, and the best match as a person types, so Enter
   * chooses it. `false` leaves the highlight to the arrow keys, the pointer or `highlight`.
   * @default true
   */
  autoHighlight?: boolean;
};

/** The options a picker whose config sets `search` reads: a search the host can follow, control or run itself. */
export type PickerSearchOptions = {
  /** What the search field holds. Passing it controls it: change it in `onQueryChange`. */
  query?: string;
  /**
   * What the search field holds at first, when `query` isn't passed.
   * @default ""
   */
  defaultQuery?: string;
  /** Called when a person types or `search` runs, with why. */
  onQueryChange?: (query: string, details: ChangeDetails<CommandQueryChangeReason>) => void;
  /**
   * `false` shows the rows as they are, for results the host searched itself, and leaves them in its order.
   * @default true
   */
  filter?: boolean;
  /**
   * Whether the host's results are loading or failed, which a status line says and the list's `aria-busy` follows.
   * @default "idle"
   */
  status?: AsyncOptionsStatus;
  /**
   * The status line while `status` is `"loading"`.
   * @default "Searching"
   */
  loadingText?: string;
  /**
   * The status line while `status` is `"error"`.
   * @default "Search failed"
   */
  errorText?: string;
};

/** The option a picker whose config sets `select` calls when a row is chosen. */
export type PickerSelectOptions = {
  /** Called when a person or `select` chooses a row, by its `value`. Cancel it to keep the list open. */
  onSelect?: (value: string, details: ChangeDetails<PickerValueChangeReason>) => void;
};

export type PickerBaseState<Value extends PickerValue = string> = PopupState & {
  selectionText?: Translate<PickerSelectionMessages>;
  /** The items, from the component's `toItems`. */
  items: PickerItem<unknown>[];
  /** The rows the first page shows while the search is empty, in place of `items`, from the component's `emptyItems`. */
  emptyItems: PickerItem<unknown>[] | undefined;
  /** The `actions`. */
  actions: PickerAction<unknown>[];
  /** The chosen item's `value`. */
  value: Value | null;
  /** The `label`, else the component's. */
  label: string;
  /** The `placeholder`, else the component's (Picker: "Search…"). */
  placeholder: string;
  /** The `emptyText`, else the component's (Picker: "No matches"). */
  emptyText: string;
  /** The `backLabel`, else "Back". */
  backLabel: string;
  /** Whether `onAction` is set, or the component's footer `actions` hold any. */
  canRun: boolean;
  /** Whether choosing a row calls `onSelect`, for a picker whose config sets `select`. */
  canSelect: boolean;
  /** Whether the search narrows the rows: `false` for results the host searched. */
  filter: boolean;
  /** Whether the host's results are loading or failed. */
  status: AsyncOptionsStatus;
  /** What the status line says, for a picker whose config sets `search`; `undefined` renders none. */
  statusText: string | undefined;
  /** The `disabled` option. */
  disabled: boolean;
  /** The `motion` option. */
  motion: MotionMode;
  /** A line under the list, like what a model's cost means, from the component's `note`; empty renders none. */
  note: string;
  /** What the search field holds on the current page. */
  query: string;
  /** The open pages, by the `value` of the item that opened each, from the first. Empty on the first page. */
  pages: string[];
  /** Whether choosing a row or running an action closes the list, unless the row says otherwise. */
  closeOnSelect: boolean;
  /** The `highlight` option: the highlighted item's `value` while it's controlled, else `undefined`. */
  highlight: string | null | undefined;
  /** The `autoHighlight` option. */
  autoHighlight: boolean;
  /** Whether the list is a modal dialog over the page, read as the picker mounts. */
  dialog: boolean;
  /** Whether a row has bound, so its `shortcut` can be written as this platform shows it. */
  shortcuts: boolean;
  /** The rows near view in a virtualized list. */
  virtualItems: VirtualItem[];
};

/** What the trigger shows: the chosen item's label and icon, or the `label` while none is chosen. */
export type PickerTriggerState = PopupTriggerState & { text: string; icon: unknown; chosen: boolean };

/** What the `command` part hands UI SDK Command: pass `props` to it, and render `pages` inside it. */
export type PickerCommandState = {
  props: {
    /** The primitive's own, which it resets the search and pages through when the list opens. */
    controller: CommandController;
    /**
     * Typing keeps the rows with its letters in order, or with its text as typed (`"contains"`), or `false` keeps every
     * row, for the host's results.
     */
    filter: "fuzzy" | "contains" | false;
    /** Whether the host's results are loading or failed. */
    status: AsyncOptionsStatus;
    /** What the search field holds as a Command mounts. */
    defaultQuery: string;
    /** Whether the best match is highlighted as a person types, so Enter chooses it. */
    autoHighlight: boolean;
    /** The highlighted row's key, while the host controls `highlight`. */
    value?: string | null;
    /** Follows the highlight, for `onHighlightChange`. */
    onValueChange: (value: string | null, details: CommandValueChangeDetails) => void;
    /** Chooses an item, runs an action or goes back, by the row's key. */
    onAction: (value: string, details: CommandActionDetails) => void;
    /** Follows the search, for the description's marks. */
    onQueryChange: (query: string, details: ChangeDetails<CommandQueryChangeReason>) => void;
    /** Follows the open pages. */
    onPagesChange: (pages: string[], details: ChangeDetails<CommandPagesChangeReason>) => void;
  };
  /** Names the search field. */
  label: string;
  /** The search field's placeholder. */
  placeholder: string;
  /** What shows while nothing matches. */
  emptyText: string;
  /** What the status line says: render a `CommandStatus` with it, unless it's `undefined`. */
  statusText: string | undefined;
  /** Every page of rows: render each in a `CommandPage` with its `page` as the value. */
  pages: PickerPage[];
  /** The search field's `aria-keyshortcuts`, for a shortcut that acts on the highlighted row. */
  keyshortcuts?: string;
  /**
   * For Model Selector's large catalogs: render the default rows with these `props` and `pages`, and only those near
   * view. Rows of your own render in full, with `props` and `pages` as above.
   */
  virtual?: { props: PickerCommandState["props"]; pages: PickerPage[] };
};

/** What a row's `item` part shows. */
export type PickerItemState = {
  row: PickerRow;
  /** The description, split into what the search matched and what it didn't, while the label didn't match. */
  description: MatchSegment[];
  /** The label, split likewise, where Command can't mark it itself, as in a virtualized list. */
  labelSegments?: MatchSegment[];
  /** Whether it shows a check: the chosen item, or an item whose `checked` is on. */
  chosen: boolean;
  /** Whether the picker marks the chosen item. */
  check: boolean;
  /** The item's `shortcut` as this platform shows it, like `⌘⇧P`. Empty until a row binds, so a server renders none. */
  shortcut: string;
};

type Popup = ReturnType<typeof createPopup<PickerBaseOptions, PickerBaseState, typeof popoverPreset>>;

type SearchContext = PrimitiveContext<PickerSearchOptions, PickerBaseState, string>;

export type PickerBaseApi<Value extends PickerValue = string> = Omit<Popup, "open" | "close"> & {
  /** Opens the list. Offered only while it's closed and enabled. Returns whether the change was accepted. */
  readonly open: (() => boolean) | undefined;
  /** Closes the list. Offered only while it's open. Returns whether the change was accepted. */
  readonly close: (() => boolean) | undefined;
  /** The chosen item's `value`. */
  getValue: () => Value | null;
  /**
   * Chooses an item by its `value`, on any page, leaving the list as it is. Returns `false` for an unknown or disabled
   * one, or a refused change. Offered only while the picker is enabled.
   */
  readonly setValue: ((value: string) => boolean) | undefined;
  /** Runs one of the `actions` by its `id`, leaving the list as it is. Offered only while `onAction` is set and the picker is enabled. */
  readonly run: ((id: string) => boolean) | undefined;
  /**
   * Chooses a row by its `value`, on any page, calling `onSelect` and leaving the list as it is. Returns `false` for an
   * unknown or disabled one, or a canceled call. Offered only while `onSelect` is set, for a picker whose config sets
   * `select`, and the picker is enabled.
   */
  readonly select: ((value: string) => boolean) | undefined;
  /**
   * Searches for `query`, as typing it would. Returns `false` for a refused change. Offered only for a picker whose
   * config sets `search`, while it's enabled.
   */
  readonly search: ((query: string) => boolean) | undefined;
  /** Every item that can be chosen and every action, for agents. */
  getChoices: () => { value: string; label: string; disabled?: boolean }[];
  /** Hands the trigger its text and icon. Called by the trigger slot. */
  triggerState: (state: PickerBaseState<Value>) => { text: string; icon: unknown; chosen: boolean };
  /** The trigger's and root's name: the `label`, and the chosen item's after it. */
  name: (state: PickerBaseState<Value>) => string;
  /** Hands UI SDK Command its props and the rows. Called by the command slot. */
  commandState: (state: PickerBaseState<Value>) => PickerCommandState;
  /** Hands a row's `item` part what it shows, by its row key. */
  itemState: (state: PickerBaseState<Value>, key: string) => PickerItemState | undefined;
  /** UI SDK Command's events on Web Components, heard by the command slot through `hearComposed`. */
  composedEvents: Record<string, ComposedHandler>;
  /** Hands the `rows` part the virtualized rows in view, and the height of them all. */
  virtualState: (state: PickerBaseState<Value>) => PickerVirtualState;
  /** Renders only the rows near view in the list around `el`. Returns a cleanup. */
  bindRows: (el: HTMLElement) => () => void;
};

type Slot<
  State extends PickerBaseState<PickerValue>,
  Api,
  Props extends object = BaseSlotProps,
  Public extends object = Record<never, never>,
> = SlotDefinition<State, Api, Props, Public>;

export type PickerBaseSlots<State extends PickerBaseState<PickerValue>, Api> = {
  root: Slot<State, Api>;
  trigger: Slot<State, Api, PopupTriggerProps & BaseSlotProps, PickerTriggerState>;
  backdrop: Slot<State, Api, BaseSlotProps, PopupPartState>;
  content: Slot<State, Api, PopupContentProps & BaseSlotProps, PopupContentState>;
  viewport: Slot<State, Api>;
  command: Slot<State, Api, BaseSlotProps, PickerCommandState>;
  item: Slot<State, Api, BaseSlotProps & { value?: string }, PickerItemState>;
  note: Slot<State, Api, BaseSlotProps, { note: string }>;
  rows: Slot<State, Api, BaseSlotProps, PickerVirtualState>;
};

export type PickerBaseConfig<Options, Value extends PickerValue = string> = {
  initialValue?: (options: Options) => Value | null;
  nextValue?: (value: string, current: Value | null, options: Options) => Value;
  /** Written as the root's `data-kind`. */
  kind: string;
  /** The rows to choose from, read whenever the options change. */
  toItems: (options: Options) => PickerItem<unknown>[];
  /** The `label` when the options have none. */
  label: string;
  /**
   * The `placeholder` when the options have none.
   * @default "Search…"
   */
  placeholder?: string;
  /**
   * The `emptyText` when the options have none.
   * @default "No matches"
   */
  emptyText?: string;
  /**
   * Whether the chosen item shows a check.
   * @default true
   */
  check?: boolean;
  /**
   * `"dialog"` opens the list in a modal dialog over the page, a sheet on small touch screens. A function reads it from
   * the options as the picker mounts.
   * @default "popover"
   */
  popup?: "popover" | "dialog" | ((options: Options) => "popover" | "dialog" | undefined);
  /**
   * Whether the trigger is the shared `data-kind-trigger`, rather than a button the component's stylesheet draws.
   * @default false
   */
  sharedTrigger?: boolean;
  /**
   * Choosing a row calls the `onSelect` option (`PickerSelectOptions`) and closes the list instead of choosing it, so
   * nothing is chosen and no row shows a check. `"option"` does so only while `onSelect` is set, and chooses otherwise.
   * @default false
   */
  select?: boolean | "option";
  /**
   * Reads `query`, `defaultQuery`, `onQueryChange`, `filter`, `status`, `loadingText` and `errorText`
   * (`PickerSearchOptions`) from the options.
   * @default false
   */
  search?: boolean;
  /** The rows the first page shows while the search is empty, in place of the items. */
  emptyItems?: (options: Options) => PickerItem<unknown>[] | undefined;
  /**
   * Orders the first page's rows for a search: the items best first and the footer actions as the search shows them,
   * with whether any item holds the search. The search then keeps rows that hold its text as typed (Command's
   * `"contains"`), not just its letters in order; while no item does, the status line says the empty text.
   */
  rank?: (
    items: PickerItem<unknown>[],
    actions: PickerAction<unknown>[],
    query: string,
  ) => { items: PickerItem<unknown>[]; actions: PickerAction<unknown>[]; matched: boolean };
  /** A line under the list, read whenever the options change; empty renders none. */
  note?: (options: Options) => string;
  selectionText?: (options: Options) => Translate<PickerSelectionMessages>;
  /**
   * The component's words, read whenever the options change: its `label`, `placeholder` and `emptyText` when the
   * options have none, the Back row, the status line and, without `selectionText`, multiple selection.
   */
  messages?: (options: Options) => Translate<PickerMessages>;
  /**
   * Makes each instance's rows for the first page from its state, in place of the items, to filter or regroup them.
   * The items stay what can be chosen.
   */
  view?: () => (state: PickerBaseState<Value>) => PickerItem<unknown>[];
  /** Runs after a person or `setValue` chooses an item. */
  chosen?: (
    context: PrimitiveContext<Options, PickerBaseState<Value>, string>,
    value: string,
    event?: Event,
  ) => void;
  /**
   * Renders only the rows near view once the list is long and has no pages: pass `pickerVirtual`, which a picker
   * without it doesn't bundle.
   */
  virtual?: typeof pickerVirtual;
  /** Loads `pickerVirtual` the first time the list is long and has no pages, in place of `virtual`. */
  loadVirtual?: () => Promise<typeof pickerVirtual>;
  /** The footer rows and what running one calls, in place of the `actions` and `onAction` options. */
  actions?: {
    /** The footer rows, read whenever the options change. */
    of: (options: Options) => PickerAction<unknown>[];
    /** Runs one, returning whether its callback was canceled. */
    run: (
      context: PrimitiveContext<Options, PickerBaseState<Value>, string>,
      id: string,
      details: { reason: PickerValueChangeReason; event?: Event },
    ) => boolean;
  };
};

const noActions: PickerAction<unknown>[] = [];
const noWindow: PickerVirtualState = { sections: [], size: 0 };

/** Where focus goes as the list opens: the search field, not a control before it, like Model Selector's rail. */
export const PICKER_SEARCH = 'input:not([type="radio"])';

/**
 * Everything but the name of a picker: a button whose popover holds UI SDK Command, for Picker and Model Selector to
 * spread into their own `definePrimitive`, as Step-based components spread `stepBase`.
 * Command searches, marks matches and opens pages; the picker adds the chosen item, two-line rows, trailing text and
 * the footer actions.
 */
export const pickerBase = <
  Options extends Omit<PickerBaseOptions<Value>, "onValueChange">,
  Value extends PickerValue = string,
>(
  config: PickerBaseConfig<Options, Value>,
) => {
  const select = config.select ?? false;
  const match = config.rank ? "contains" : "fuzzy";
  const check = select !== true && (config.check ?? true);
  // Whether choosing a row calls `onSelect` instead of choosing it.
  const selecting = (state: PickerBaseState<Value>) => select === true || state.canSelect;
  const searchOf = (options: Options) => options as Options & PickerSearchOptions;
  const statusText = (options: Options, t: Translate<PickerMessages> | undefined): string | undefined => {
    if (!config.search) return undefined;
    const { status, loadingText, errorText } = searchOf(options);
    return status === "loading"
      ? (loadingText ?? t?.("searching") ?? "Searching")
      : status === "error"
        ? (errorText ?? t?.("searchFailed") ?? "Search failed")
        : "";
  };
  // A web attribute can hold any word; one Command doesn't know reads as idle.
  const statusOf = (options: Options): AsyncOptionsStatus => {
    const status = config.search ? searchOf(options).status : undefined;
    return status === "loading" || status === "error" ? status : "idle";
  };
  const presentation = (options: Options) => {
    const actions = config.actions ? config.actions.of(options) : (options.actions ?? noActions);
    const t = config.messages?.(options);
    const selectionText = config.selectionText?.(options) ?? t;
    return {
      items: config.toItems(options),
      emptyItems: config.emptyItems?.(options),
      actions,
      label: options.label ?? t?.("label") ?? config.label,
      placeholder: options.placeholder ?? t?.("placeholder") ?? config.placeholder ?? "Search…",
      emptyText: options.emptyText ?? t?.("emptyText") ?? config.emptyText ?? "No matches",
      backLabel: options.backLabel ?? t?.("back") ?? "Back",
      canRun: config.actions ? actions.length > 0 : typeof options.onAction === "function",
      canSelect: select !== false && typeof (options as PickerSelectOptions).onSelect === "function",
      filter: !config.search || searchOf(options).filter !== false,
      status: statusOf(options),
      statusText: statusText(options, t),
      disabled: options.disabled ?? false,
      motion: options.motion ?? "auto",
      note: config.note?.(options) ?? "",
      ...(selectionText && { selectionText }),
      closeOnSelect: options.closeOnSelect ?? true,
      highlight: options.highlight,
      autoHighlight: options.autoHighlight ?? true,
    };
  };
  const leafOf = (state: PickerBaseState<Value>, value: string | null) =>
    value === null ? undefined : pickerLeaves(state.items).find((item) => item.value === value);

  return {
    options: {
      actions: "value",
      label: "string",
      placeholder: "string",
      emptyText: "string",
      backLabel: "string",
      value: "value",
      defaultValue: "value",
      onValueChange: "callback",
      onAction: "callback",
      open: "boolean",
      defaultOpen: "boolean",
      onOpenChange: "callback",
      presentation: "string",
      disabled: "boolean",
      motion: "string",
      closeOnSelect: "boolean",
      highlight: "value",
      onHighlightChange: "callback",
      autoHighlight: "boolean",
    } as const,
    state: (options: Options): PickerBaseState<Value> => ({
      ...popupState(options),
      ...presentation(options),
      value:
        select === true
          ? null
          : config.initialValue
            ? config.initialValue(options)
            : (options.value ?? options.defaultValue ?? null),
      query: config.search ? (searchOf(options).query ?? searchOf(options).defaultQuery ?? "") : "",
      pages: [],
      dialog: (typeof config.popup === "function" ? config.popup(options) : config.popup) === "dialog",
      shortcuts: false,
      virtualItems: [],
    }),
    sync: (options: Options): Partial<PickerBaseState<Value>> => {
      const query = config.search ? searchOf(options).query : undefined;
      return {
        ...presentation(options),
        ...(options.open === undefined ? {} : { open: options.open }),
        ...(select === true || options.value === undefined
          ? {}
          : { value: config.initialValue ? config.initialValue(options) : options.value }),
        ...(query === undefined ? {} : { query }),
      };
    },
    controlled: ["open", "value"] as ("open" | "value")[],
    api: (context: PrimitiveContext<Options, PickerBaseState<Value>, string>): PickerBaseApi<Value> => {
      const { store } = context;
      // `createChange` reads reasons from the options type, which a generic `Options` hides.
      const typed = context as unknown as PrimitiveContext<
        PickerBaseOptions<Value>,
        PickerBaseState<Value>,
        string
      >;
      const popup = createPopup<PickerBaseOptions<Value>, PickerBaseState<Value>, typeof popoverPreset>(
        { ...typed, options: () => withAutoPresentation(typed.options()) },
        // Both presets give the same api; only how the list presents differs.
        { preset: (store.get().dialog ? dialogPreset : popoverPreset) as typeof popoverPreset },
      );
      const change = createChange(typed);
      const changeValue = config.nextValue
        ? createChange({
            ...typed,
            options: () => {
              const options = typed.options();
              const callback = options.onValueChange;
              return callback
                ? Object.create(options, {
                    onValueChange: {
                      value: (value: Value, details: ChangeDetails<PickerValueChangeReason>) =>
                        callback(copyValue(value), details),
                    },
                  })
                : options;
            },
          } as typeof typed)
        : change;
      const changeQuery = createChange(context as unknown as SearchContext);
      const controller = createCommandController();
      // A search's text as a Command mounts: the host's `query`, else empty. React mounts a new Command each time.
      let openQuery = store.get().query;
      // The controller reads `undefined` until a Command attaches it.
      const syncQuery = () => {
        const { query } = store.get();
        const shown = controller.getQuery();
        if (shown !== undefined && shown !== query) controller.setQuery(query);
      };

      // A list opens on its first page with an empty search, or the host's. React mounts a new Command each time; a
      // web one stays.
      let wasOpen = store.get().open;
      store.subscribe(() => {
        const { open } = store.get();
        if (open && !wasOpen) {
          if (controller.getPages()?.length) controller.setPages([]);
          if (!config.search) {
            if (controller.getQuery()) controller.setQuery("");
            store.set({ query: "", pages: [] });
          } else {
            store.set({ pages: [] });
            openQuery = store.get().query;
          }
        }
        // A search clears as the list closes, so `defaultQuery` and a `search` made while closed show when it opens.
        if (
          config.search &&
          !open &&
          wasOpen &&
          searchOf(context.options()).query === undefined &&
          store.get().query
        )
          changeQuery("query", "", { reason: "imperative" });
        wasOpen = open;
        if (config.search) syncQuery();
      });

      const close = (event: Event | undefined) =>
        popup.setOpen(false, event ? { reason: "item-press", event } : { reason: "item-press" });
      // A row's own `closeOnSelect` wins over the picker's.
      const closes = (own: boolean | undefined) => own ?? store.get().closeOnSelect;

      const setValue = (value: string, event?: Event) => {
        const state = store.get();
        const item = leafOf(state, value);
        if (!item || item.disabled || state.disabled) return false;
        // Choosing the chosen item changes nothing, but still counts as choosing it.
        const next = config.nextValue
          ? config.nextValue(value, state.value, context.options())
          : (value as Value);
        if (next === state.value) {
          config.chosen?.(context, value, event);
          return true;
        }
        const chosen = changeValue(
          "value",
          next,
          event ? { reason: "item-press", event } : { reason: "imperative" },
        );
        if (chosen && (!Array.isArray(next) || next.includes(value))) config.chosen?.(context, value, event);
        return chosen;
      };

      const run = (id: string, event?: Event) => {
        const state = store.get();
        if (
          !state.canRun ||
          state.disabled ||
          !state.actions.some((action) => action.id === id && !action.disabled)
        )
          return false;
        const details = event ? { reason: "item-press" as const, event } : { reason: "imperative" as const };
        const canceled = config.actions
          ? config.actions.run(context, id, details)
          : dispatch(context, "onAction", id, details);
        if (!canceled && event && closes(state.actions.find((action) => action.id === id)?.closeOnSelect))
          close(event);
        return !canceled;
      };

      const choose = (value: string, event?: Event) => {
        const state = store.get();
        const item = leafOf(state, value);
        if (!selecting(state) || !state.canSelect || !item || item.disabled || state.disabled) return false;
        return !dispatch(
          context,
          "onSelect",
          value,
          event ? { reason: "item-press", event } : { reason: "imperative" },
        );
      };

      const onAction = (key: string, { event }: CommandActionDetails) => {
        const kind = keyKind(key);
        const value = keyValue(key);
        if (kind === "back") controller.pop();
        else if (kind === "action") run(value, event);
        // A row with `items` opens its page, which Command does.
        // A choice the owner refuses keeps the list open, as a canceled action does.
        else if (selecting(store.get()) ? choose(value, event) : setValue(value, event)) {
          const state = store.get();
          if (!Array.isArray(state.value) && closes(leafOf(state, value)?.closeOnSelect)) close(event);
        }
      };
      const onQueryChange = (query: string, details?: ChangeDetails<CommandQueryChangeReason>) => {
        if (!config.search) return store.set({ query });
        if (query === store.get().query) return;
        const reason = details?.reason ?? "input-change";
        const { event } = details ?? {};
        if (!changeQuery("query", query, event ? { reason, event } : { reason })) syncQuery();
        // An owner that controls `query` and doesn't take the text has the field follow its `query` once it renders.
        else if (searchOf(context.options()).query !== undefined) requestAnimationFrame(syncQuery);
      };
      const onPagesChange = (pages: string[]) => store.set({ pages: pages.map(keyValue) });
      const onValueChange = (key: string | null, details: CommandValueChangeDetails) =>
        context
          .options()
          .onHighlightChange?.(key !== null && keyKind(key) === "item" ? keyValue(key) : null, details);

      const descriptionsOf = memo((selected: string, notSelected: string) => ({ selected, notSelected }));
      const translatedDescriptions = memo(
        (text: Translate<PickerSelectionMessages> | undefined) =>
          text && descriptionsOf(text("selected"), text("notSelected")),
      );
      const pages = memo(
        (
          items: PickerItem<unknown>[],
          actions: PickerAction<unknown>[],
          value: Value | null,
          backLabel: string,
          checks: boolean,
          shortcuts: boolean,
          descriptions: SelectionDescriptions | undefined,
        ) =>
          pickerPages(items, actions, {
            chosen: value,
            check: checks,
            backLabel,
            keyshortcuts: shortcuts ? ariaKeyshortcuts : undefined,
            descriptions,
          }),
      );
      const rows = memo((all: PickerPage[]) => {
        const byKey = new Map<string, PickerRow>();
        for (const page of all)
          for (const section of page.sections)
            for (const row of section.rows) byKey.set(row.option.value, row);
        return byKey;
      });
      const ranked = memo(
        (items: PickerItem<unknown>[], actions: PickerAction<unknown>[], query: string) =>
          config.rank?.(items, actions, query.trim()) ?? { items, actions, matched: true },
      );
      const viewOf = config.view?.() ?? ((state: PickerBaseState<Value>) => state.items);
      const rowsOf = (state: PickerBaseState<Value>) =>
        !state.query.trim()
          ? { items: state.emptyItems ?? viewOf(state), actions: state.actions, matched: true }
          : state.filter
            ? ranked(viewOf(state), state.actions, state.query)
            : { items: viewOf(state), actions: state.actions, matched: true };
      const pagesOf = (state: PickerBaseState<Value>) => {
        const { items, actions } = rowsOf(state);
        const descriptions = Array.isArray(state.value)
          ? translatedDescriptions(state.selectionText)
          : undefined;
        return pages(
          items,
          actions,
          state.value,
          state.backLabel,
          check && !selecting(state),
          state.shortcuts,
          descriptions,
        );
      };

      const commandState = memo(
        (
          all: PickerPage[],
          label: string,
          placeholder: string,
          emptyText: string,
          filter: boolean,
          status: AsyncOptionsStatus,
          statusText: string | undefined,
          defaultQuery: string,
          autoHighlight: boolean,
          highlight: string | null | undefined,
        ): PickerCommandState => ({
          props: {
            controller,
            filter: filter ? match : false,
            status,
            defaultQuery,
            autoHighlight,
            ...(highlight !== undefined && { value: highlight === null ? null : itemKey(highlight) }),
            onValueChange,
            onAction,
            onQueryChange,
            onPagesChange,
          },
          label,
          placeholder,
          emptyText,
          statusText,
          pages: all,
        }),
      );

      // Rows are rebuilt when the items or the choice change, so a row's state is kept while its marks stay the same.
      const items = new WeakMap<PickerRow, { marks: string; state: PickerItemState }>();
      // A row's last state by key, for its part while it leaves, like when the search clears as the list closes.
      const shown = new Map<string, PickerItemState>();
      const itemState = (
        row: PickerRow,
        query: string,
        value: Value | null,
        checks: boolean,
        shortcuts: boolean,
      ): PickerItemState => {
        const description =
          row.description && query && !matchRanges(row.label, query, match).length
            ? matchSegments(row.description, matchRanges(row.description, query, match))
            : row.description
              ? [{ text: row.description, match: false }]
              : [];
        const shortcut = shortcuts && row.shortcut ? formatShortcut(row.shortcut) : "";
        const marks = JSON.stringify([description, shortcut]);
        const last = items.get(row);
        if (last?.marks === marks) return last.state;
        const state = {
          row,
          description,
          chosen:
            row.checked ??
            (checks &&
              row.kind === "item" &&
              !row.opens &&
              (Array.isArray(value) ? value.includes(row.value) : row.value === value)),
          check: checks,
          shortcut,
        };
        items.set(row, { marks, state });
        return state;
      };

      const triggerState = memo((item: PickerItem<unknown> | undefined, label: string) => ({
        text: item?.label ?? label,
        icon: item?.icon,
        chosen: item !== undefined,
      }));
      const selectionSummary = ({ value, selectionText }: PickerBaseState<Value>) =>
        Array.isArray(value) && value.length > 1
          ? (selectionText?.("selectionCount", { count: value.length }) ?? `${value.length} selected`)
          : undefined;

      const listed = (state: PickerBaseState<Value>) => commandStateOf(state);
      // The whole first page while the empty search shows `emptyItems`, so a virtualized Command has every row to
      // search as the first character is typed, before the new rows are listed.
      const allPages = memo(
        (
          items: PickerItem<unknown>[],
          actions: PickerAction<unknown>[],
          value: Value | null,
          backLabel: string,
        ) => pickerPages(items, actions, { chosen: value, check: false, backLabel }),
      );
      const everything = (state: PickerBaseState<Value>) =>
        state.emptyItems && !state.query.trim()
          ? allPages(viewOf(state), state.actions, state.value, state.backLabel)[0]?.sections
          : undefined;
      let virtual = config.virtual?.(store, controller, listed, everything);
      const { loadVirtual } = config;
      if (loadVirtual) {
        const large = memo(pickerVirtualizes);
        let stop: (() => void) | undefined;
        const load = () => {
          if (!large(store.get().items)) return false;
          stop?.();
          void loadVirtual().then((create) => {
            virtual = create(store, controller, listed, everything);
            // A new array, so every part reads the list again, now with its virtual rows.
            store.set({ virtualItems: [] });
          });
          return true;
        };
        if (!load()) {
          stop = store.subscribe(() => {
            load();
          });
        }
      }
      const commandStateOf = (state: PickerBaseState<Value>) =>
        commandState(
          pagesOf(state),
          state.label,
          state.placeholder,
          state.emptyText,
          state.filter,
          state.status,
          // A ranked footer always shows, so Command's own empty text never does.
          state.statusText === "" && state.canRun && !rowsOf(state).matched
            ? state.emptyText
            : state.statusText,
          openQuery,
          state.autoHighlight,
          state.highlight,
        );

      // Command fires each on `ui-command`, which carries the new value in `detail.value`.
      const composedEvents: Record<string, ComposedHandler> = {
        valuechange: (detail, event) => {
          virtual?.composedEvents.valuechange?.(detail, event);
          if ((event.target as Element).localName !== "ui-command") return;
          const { value, ...details } = detail as { value: string | null } & CommandValueChangeDetails;
          onValueChange(value, details);
        },
        action: (detail, event) => {
          if ((event.target as Element).localName !== "ui-command") return;
          const { value, ...details } = detail as { value: string } & CommandActionDetails;
          onAction(value, details);
        },
        querychange: (detail, event) => {
          if ((event.target as Element).localName !== "ui-command") return;
          const {
            value,
            reason,
            event: cause,
          } = detail as {
            value: string;
            reason?: CommandQueryChangeReason;
            event?: Event;
          };
          onQueryChange(value, {
            reason: reason ?? "input-change",
            ...(cause ? { event: cause } : {}),
          } as ChangeDetails<CommandQueryChangeReason>);
        },
        pageschange: (detail, event) => {
          if ((event.target as Element).localName === "ui-command")
            onPagesChange((detail as { value: string[] }).value);
        },
      };

      return {
        ...popup,
        get open() {
          const { open, disabled } = store.get();
          return open || disabled ? undefined : () => popup.setOpen(true);
        },
        get close() {
          return store.get().open ? () => popup.setOpen(false) : undefined;
        },
        getValue: () => copyValue(store.get().value),
        get setValue() {
          const state = store.get();
          return selecting(state) || state.disabled ? undefined : (value: string) => setValue(value);
        },
        get select() {
          const { canSelect, disabled } = store.get();
          return canSelect && !disabled ? (value: string) => choose(value) : undefined;
        },
        get search() {
          return config.search && !store.get().disabled
            ? (query: string) =>
                query === store.get().query || changeQuery("query", query, { reason: "imperative" })
            : undefined;
        },
        get run() {
          const { canRun, disabled } = store.get();
          return canRun && !disabled ? (id: string) => run(id) : undefined;
        },
        getChoices: () => {
          const state = store.get();
          return [
            ...pickerLeaves(state.items).map(({ value, label, disabled }) => ({ value, label, disabled })),
            ...(state.canRun ? state.actions.map(({ id, label }) => ({ value: id, label })) : []),
          ];
        },
        triggerState: (state) => {
          const summary = selectionSummary(state);
          return summary === undefined
            ? triggerState(leafOf(state, latestPickerValue(state.value)), state.label)
            : { text: summary, icon: undefined, chosen: true };
        },
        name: (state) => {
          const summary = selectionSummary(state);
          if (summary !== undefined) return `${state.label}, ${summary}`;
          const item = leafOf(state, latestPickerValue(state.value));
          return item ? `${state.label}, ${item.label}` : state.label;
        },
        commandState: (state) =>
          virtual ? virtual.decorate(commandStateOf(state), state) : commandStateOf(state),
        itemState: (state, key) => {
          const row = rows(pagesOf(state)).get(key);
          if (!row) return shown.get(key);
          const made = itemState(row, state.query, state.value, check && !selecting(state), state.shortcuts);
          const next = virtual ? virtual.itemState(made, state) : made;
          shown.set(key, next);
          return next;
        },
        composedEvents,
        virtualState: (state) => virtual?.virtualState(state) ?? noWindow,
        bindRows: (el) => virtual?.bindRows(el) ?? (() => {}),
      };
    },
    slots: <State extends PickerBaseState<Value>, Api extends PickerBaseApi<Value>>(
      slot: SlotFactory<State, Api>,
    ): PickerBaseSlots<State, Api> => {
      const trigger = popupTrigger(slot);
      const backdrop = popupBackdrop(slot);
      const content = popupContent(slot);
      return {
        root: slot({
          role: "group",
          attrs: (state, { api }) => ({
            "aria-label": api.name(state),
            "data-kind": config.kind,
            "data-picker-part": "root",
            "data-open": state.open ? "" : undefined,
            "data-disabled": state.disabled ? "" : undefined,
            "data-motion": state.motion,
          }),
        }),
        trigger: slot<PopupTriggerProps & BaseSlotProps, PickerTriggerState>({
          ...trigger,
          state: (state, part) => ({
            ...(trigger.state?.(state, part) as PopupTriggerState),
            ...part.api.triggerState(state),
          }),
          attrs: (state, part) => ({
            ...trigger.attrs?.(state, part),
            type: "button",
            "aria-label": part.api.name(state),
            "data-kind-trigger": config.sharedTrigger ? "" : undefined,
            "data-picker-part": "trigger",
          }),
        }),
        // The scrim behind a dialog, present only while the list is one.
        backdrop: slot<BaseSlotProps, PopupPartState>({
          ...backdrop,
          present: (state, part) => state.dialog && (backdrop.present?.(state, part) ?? true),
          attrs: (state, part) => ({ ...backdrop.attrs?.(state, part), "data-kind-scrim": "" }),
        }),
        content: slot<PopupContentProps & BaseSlotProps, PopupContentState>({
          ...content,
          attrs: (state, part) => {
            const attrs = content.attrs?.(state, part);
            return {
              ...attrs,
              // A dialog without a title is named by its trigger, so one opened from a shortcut takes the label.
              "aria-label":
                attrs?.["aria-label"] ??
                (state.dialog && !attrs?.["aria-labelledby"] ? state.label : undefined),
              "data-kind-popup": "",
              "data-picker-part": "content",
              "data-motion": state.motion,
              "data-kind-dialog": state.dialog ? "" : undefined,
            };
          },
        }),
        // The full-screen element the content sits in while it presents as a sheet: render it around the content then.
        viewport: popupViewport(slot),
        command: slot<BaseSlotProps, PickerCommandState>({
          state: (state, { api }) => api.commandState(state),
          attrs: () => ({ "data-picker-part": "command" }),
          bind: (el, { api }) => hearComposed(el, api.composedEvents),
        }),
        item: slot<BaseSlotProps & { value?: string }, PickerItemState>({
          props: { value: "string" },
          state: (state, { api, props }) => api.itemState(state, props.value ?? "") as PickerItemState,
          attrs: (state, { api, props }) => {
            const item = api.itemState(state, props.value ?? "");
            return {
              "data-picker-part": "item",
              "data-row": item?.row.kind,
              "data-chosen": item?.chosen ? "" : undefined,
              "data-opens": item?.row.opens ? "" : undefined,
            };
          },
          // Shortcuts read the platform, so a server renders none and rows show them once one binds.
          bind: (_el, { store }) => {
            if (!store.get().shortcuts) store.set({ shortcuts: true } as Partial<State>);
          },
        }),
        note: slot<BaseSlotProps, { note: string }>({
          present: (state) => state.note !== "",
          state: (state) => ({ note: state.note }),
          attrs: () => ({ "data-picker-part": "note" }),
        }),
        // The rows near view of a long list, which the render layers draw in place of Command's: see `virtual`.
        rows: slot<BaseSlotProps, PickerVirtualState>({
          state: (state, { api }) => api.virtualState(state),
          attrs: (state, { api }) => ({
            "data-picker-part": "rows",
            // As tall as every row, so the list scrolls as far as they all would.
            style: css({ "--kind-picker-rows": `${api.virtualState(state).size}px` }),
          }),
          bind: (el, { api }) => api.bindRows(el),
        }),
      };
    },
    agent: {
      actions: ["open", "close", "setValue", "run"],
      items: (api: PickerBaseApi<Value>) => api.getChoices(),
      closed: true,
    },
  };
};
