import {
  type ChangeDetails,
  createPopup,
  type PopupContentProps,
  type PopupContentState,
  type PopupPartState,
  type PopupState,
  type PopupTriggerProps,
  type PopupTriggerState,
  popupBackdrop,
  popupClose,
  popupContent,
  popupState,
  popupTitle,
  popupTrigger,
  popupViewport,
  type SlotDefinition,
} from "@ui-sdk/core";
import { type DialogOpenChangeReason, dialogPreset } from "@ui-sdk/core/dialog";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { ariaKeyshortcuts, formatShortcut, shortcuts } from "@ui-sdk/core/shortcuts";
import { definePrimitive } from "../define-primitive.js";
import { type LabelOptions, type Translate, translatorFor } from "../messages.js";
import type { MotionMode } from "../motion/index.js";
import { withAutoPresentation } from "../presentation.js";
import { bindShortcut, type ShortcutOption, shortcutAttribute, shortcutKeys } from "../shortcut.js";
import { SHORTCUTS_SHEET_MESSAGES, type ShortcutsSheetMessages } from "./messages.js";

export type ShortcutsSheetPresentation = "auto" | "dialog" | "sheet";

/** A shortcut the sheet lists though nothing registered it, like Enter to send in a composer. */
export type ShortcutsSheetItem = {
  /** The keys, in UI SDK's shortcut syntax, like `"mod+enter"`. */
  keys: string;
  /** What it does, like "Send". */
  description: string;
  /** The group it's listed under, a key of `groupLabels`. Without one, "General". */
  group?: string;
};

/** A shortcut as the sheet lists it: its keys as this platform writes them, and what it does. */
export type ShortcutsSheetEntry = { keys: string; hint: string; description: string };

/** The shortcuts of one group, in the order they were registered. */
export type ShortcutsSheetGroup = { id: string; label: string; entries: ShortcutsSheetEntry[] };

export type ShortcutsSheetOptions = LabelOptions<ShortcutsSheetMessages> & {
  /**
   * Names the trigger, the dialog and the sheet for assistive technology and agents.
   * @default "Keyboard shortcuts"
   */
  label?: string;
  /**
   * The keys that open the sheet, like `"?"`, registered as a page shortcut with UI SDK and listed with the rest, or a
   * `ShortcutBinding` your app's keymap runs.
   */
  shortcut?: ShortcutOption;
  /** Shortcuts to list though nothing registered them, after the registered ones of their group. */
  items?: ShortcutsSheetItem[];
  /**
   * Whether the sheet lists the shortcuts registered with UI SDK. Turn it off when your app keeps its own keymap and
   * passes every row in `items`.
   * @default true
   */
  registered?: boolean;
  /**
   * The names of groups, by a shortcut's UI SDK `scope` or an item's `group`. A group without one is named by its key.
   * Shortcuts with neither are under "General" (`labels.general`).
   */
  groupLabels?: Record<string, string>;
  /**
   * What the sheet says when nothing is listed.
   * @default "No shortcuts here."
   */
  emptyText?: string;
  /** Leaves the trigger and the shortcut that opens the sheet off. */
  disabled?: boolean;
  /** Whether the sheet is open. Passing it controls it. */
  open?: boolean;
  /**
   * Whether the sheet is open at first, when `open` isn't passed.
   * @default false
   */
  defaultOpen?: boolean;
  /** Called when the sheet opens or closes, with what caused it. */
  onOpenChange?: (open: boolean, details: ChangeDetails<DialogOpenChangeReason | "shortcut">) => void;
  /**
   * How the sheet presents. `"auto"` is a bottom sheet on small touch screens and a centered dialog elsewhere.
   * @default "auto"
   */
  presentation?: ShortcutsSheetPresentation;
  /**
   * The dialog rises in at full motion and only fades, in 120 ms, under reduced motion. `"auto"` follows
   * `prefers-reduced-motion`.
   * @default "auto"
   */
  motion?: MotionMode;
};

export type ShortcutsSheetState = PopupState & {
  /** The `label`, else "Keyboard shortcuts". */
  label: string;
  /** The `shortcut` option. */
  shortcut: string | undefined;
  emptyText: string;
  disabled: boolean;
  motion: MotionMode;
  /** What the sheet lists, read from UI SDK's registered shortcuts each time it opens. */
  groups: ShortcutsSheetGroup[];
  /** Reads the sheet's words from `labels`, `messages` and the English defaults. */
  t: Translate<ShortcutsSheetMessages>;
  /** The `shortcut` for `aria-keyshortcuts`. Unset until the root binds, since it depends on the platform. */
  keyshortcuts: string | undefined;
};

type Popup = ReturnType<typeof createPopup<ShortcutsSheetOptions, ShortcutsSheetState, typeof dialogPreset>>;

export type ShortcutsSheetApi = Omit<Popup, "open" | "close"> & {
  /** Opens the sheet. Offered while it's closed. */
  readonly open: (() => boolean) | undefined;
  /** Closes the sheet. Offered while it's open. */
  readonly close: (() => boolean) | undefined;
  /** Reads what the sheet lists again, as opening it does. */
  refresh: () => void;
  /** Binds the `shortcut` while the root is in the page, and returns a function that unbinds it. The root calls it. */
  bindKeys: () => () => void;
};

type Slot<
  Props extends object = BaseSlotProps,
  Public extends object = Record<never, never>,
> = SlotDefinition<ShortcutsSheetState, ShortcutsSheetApi, Props, Public>;

type ShortcutsSheetSlots = {
  root: Slot;
  trigger: Slot<PopupTriggerProps & BaseSlotProps, PopupTriggerState & { label: string }>;
  backdrop: Slot<BaseSlotProps, PopupPartState>;
  viewport: Slot;
  content: Slot<PopupContentProps & BaseSlotProps, PopupContentState>;
  title: Slot<BaseSlotProps, { label: string }>;
  list: Slot<BaseSlotProps, { groups: ShortcutsSheetGroup[] }>;
  empty: Slot<BaseSlotProps, { text: string }>;
  close: Slot<BaseSlotProps, { label: string }>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ShortcutsSheetPrimitive = ReturnType<
  typeof definePrimitive<ShortcutsSheetOptions, ShortcutsSheetState, ShortcutsSheetApi, ShortcutsSheetSlots>
>;

const GENERAL = "general";

/**
 * Groups shortcuts by their scope or group, in the order each group first appears, leaving out those that don't say
 * what they do and the second of two with the same keys and words (two search boxes on one page).
 */
export const shortcutsSheetGroups = (
  registered: readonly {
    keys: string;
    hint: string;
    description?: string | undefined;
    scope?: string | undefined;
  }[],
  items: readonly ShortcutsSheetItem[] = [],
  groupLabels: Record<string, string> = {},
  generalLabel = "General",
): ShortcutsSheetGroup[] => {
  const groups = new Map<string, ShortcutsSheetGroup>();
  const seen = new Set<string>();
  const add = (id: string, entry: ShortcutsSheetEntry) => {
    const key = `${entry.hint}\n${entry.description}`;
    if (seen.has(key)) return;
    seen.add(key);
    let group = groups.get(id);
    if (!group) {
      group = {
        id,
        label: (Object.hasOwn(groupLabels, id) && groupLabels[id]) || (id === GENERAL ? generalLabel : id),
        entries: [],
      };
      groups.set(id, group);
    }
    group.entries.push(entry);
  };
  for (const { keys, hint, description, scope } of registered)
    if (description) add(scope ?? GENERAL, { keys, hint, description });
  for (const { keys, description, group } of items)
    if (keys && description) add(group ?? GENERAL, { keys, hint: formatShortcut(keys), description });
  // General first, then the rest in the order their first shortcut came.
  const general = groups.get(GENERAL);
  groups.delete(GENERAL);
  return general ? [general, ...groups.values()] : [...groups.values()];
};

const presentation = (options: ShortcutsSheetOptions) => {
  const t = translatorFor(SHORTCUTS_SHEET_MESSAGES, options);
  return {
    t,
    label: options.label || t("label"),
    shortcut: shortcutKeys(options.shortcut),
    emptyText: options.emptyText || t("empty"),
    disabled: options.disabled ?? false,
    motion: options.motion ?? "auto",
  };
};

/**
 * A dialog that lists the page's keyboard shortcuts: every one registered with UI SDK's `registerShortcut` that has a
 * `description` and would run now, grouped by its `scope`, plus the `items` the host lists itself. It reads them as it
 * opens, before its own modal pauses the page's shortcuts, so it shows what works on the page behind it.
 */
export const shortcutsSheetPrimitive: ShortcutsSheetPrimitive = definePrimitive<
  ShortcutsSheetOptions,
  ShortcutsSheetState,
  ShortcutsSheetApi,
  ShortcutsSheetSlots
>({
  name: "kind-shortcuts-sheet",
  options: {
    messages: "value",
    labels: "value",
    label: "string",
    shortcut: shortcutAttribute,
    items: "value",
    registered: "boolean",
    groupLabels: "value",
    emptyText: "string",
    disabled: "boolean",
    open: "boolean",
    defaultOpen: "boolean",
    onOpenChange: "callback",
    presentation: "string",
    motion: "string",
  },
  state: (options) => ({
    ...popupState({ open: options.open ?? options.defaultOpen ?? false }),
    ...presentation(options),
    groups: [],
    keyshortcuts: undefined,
  }),
  sync: (options) => ({
    ...presentation(options),
    ...(options.open === undefined ? {} : { open: options.open }),
  }),
  controlled: ["open"],
  api: (context) => {
    const { store } = context;
    const popup = createPopup<ShortcutsSheetOptions, ShortcutsSheetState, typeof dialogPreset>(
      { ...context, options: () => withAutoPresentation(context.options()) },
      { preset: dialogPreset },
    );
    const refresh = () => {
      const { items, groupLabels, registered } = context.options();
      // Only a browser has shortcuts to list.
      if (typeof document === "undefined") return;
      store.set({
        groups: shortcutsSheetGroups(
          registered === false ? [] : shortcuts.list(),
          items,
          groupLabels,
          store.get().t("general"),
        ),
      });
    };
    let shortcut: ReturnType<typeof bindShortcut> | undefined;
    context.onOptions(() => shortcut?.refresh());
    const bindKeys = () => {
      // A page shortcut, which a modal pauses; the keys are read on each press.
      const unbind = bindShortcut(
        () => context.options().shortcut,
        (event) => popup.setOpen(true, event ? { reason: "shortcut", event } : { reason: "shortcut" }),
        { description: store.get().label, when: () => !store.get().disabled },
      );
      shortcut = unbind;
      return () => {
        unbind();
        shortcut = undefined;
      };
    };
    // Read as `open` turns on, in the same store write, before the dialog's layer pauses the page's shortcuts.
    let open = store.get().open;
    store.subscribe(() => {
      const next = store.get().open;
      if (next === open) return;
      open = next;
      if (next) refresh();
    });
    return {
      ...popup,
      get open() {
        return store.get().open || store.get().disabled ? undefined : () => popup.setOpen(true);
      },
      get close() {
        return store.get().open ? () => popup.setOpen(false) : undefined;
      },
      refresh,
      bindKeys,
    };
  },
  slots: (slot) => {
    const trigger = popupTrigger(slot);
    const backdrop = popupBackdrop(slot);
    const content = popupContent(slot);
    const title = popupTitle(slot);
    const close = popupClose(slot);
    return {
      // A group named by the label, since the agent bridge names a component by its root.
      root: slot({
        role: "group",
        attrs: (state) => ({
          "aria-label": state.label,
          "data-shortcuts-sheet-part": "root",
          "data-motion": state.motion,
        }),
        bind: (_el, { store, api }) => {
          const show = () => {
            const { shortcut } = store.get();
            const keys = shortcut ? ariaKeyshortcuts(shortcut) : undefined;
            if (store.get().keyshortcuts !== keys) store.set({ keyshortcuts: keys });
          };
          show();
          const unsubscribe = store.subscribe(show);
          if (store.get().open) api.refresh();
          const unregister = api.bindKeys();
          return () => {
            unsubscribe();
            unregister();
          };
        },
      }),
      trigger: slot({
        ...trigger,
        state: (state, part) => ({
          ...(trigger.state?.(state, part) as PopupTriggerState),
          label: state.label,
        }),
        attrs: (state, part) => ({
          ...trigger.attrs?.(state, part),
          type: "button",
          disabled: state.disabled ? "" : undefined,
          "aria-keyshortcuts": state.keyshortcuts,
          "data-kind-button": "",
          "data-shortcuts-sheet-part": "trigger",
        }),
      }),
      backdrop: slot({
        ...backdrop,
        attrs: (state, part) => ({
          ...backdrop.attrs?.(state, part),
          "data-kind-scrim": "",
          "data-shortcuts-sheet-part": "backdrop",
          "data-motion": state.motion,
        }),
      }),
      // The full-screen element the content sits in while it presents as a sheet: render it around the content then.
      viewport: popupViewport(slot),
      content: slot({
        ...content,
        attrs: (state, part) => ({
          ...content.attrs?.(state, part),
          // A sheet is UI SDK's, which slides it in, so it draws its own surface.
          "data-kind-dialog": state.presentation === "sheet" ? undefined : "",
          "data-shortcuts-sheet-part": "content",
          "data-motion": state.motion,
        }),
      }),
      title: slot({
        ...title,
        state: (state) => ({ label: state.label }),
        attrs: (state, part) => ({
          ...title.attrs?.(state, part),
          "data-kind-dialog-title": "",
          "data-shortcuts-sheet-part": "title",
        }),
      }),
      list: slot({
        present: (state) => state.groups.length > 0,
        state: (state) => ({ groups: state.groups }),
        attrs: () => ({ "data-shortcuts-sheet-part": "list" }),
      }),
      empty: slot({
        present: (state) => state.groups.length === 0,
        state: (state) => ({ text: state.emptyText }),
        attrs: () => ({ "data-shortcuts-sheet-part": "empty" }),
      }),
      close: slot({
        ...close,
        state: (state) => ({ label: state.t("done") }),
        attrs: (state, part) => ({
          ...close.attrs?.(state, part),
          type: "button",
          "data-kind-button": "primary",
          "data-kind-size": "lg",
          "data-shortcuts-sheet-part": "close",
        }),
      }),
    };
  },
  agent: { actions: ["open", "close"] },
});
