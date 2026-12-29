import { type ShortcutsSheetGroup, shortcutsSheetPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { type Component, defineComponent, h, type Slots } from "vue";
import { withMessages } from "./internal/messages.js";

const parts = createParts(shortcutsSheetPrimitive, {
  root: "div",
  trigger: "button",
  backdrop: "div",
  viewport: "div",
  content: "div",
  title: "h2",
  list: "div",
  empty: "p",
  close: "button",
});

function withDefault<C extends Component>(part: C, name: string, fallback: (scope: never) => unknown): C {
  const Part = defineComponent({
    name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => h(part, attrs, { ...slots, default: slots.default ?? fallback } as Slots);
    },
  });
  return Part as unknown as C;
}

/** Opens the sheet. Its `label`, unless you fill its slot. */
export const ShortcutsSheetTrigger = withDefault(
  parts.Trigger,
  "ShortcutsSheetTrigger",
  ({ state }: { state: { label: string } }) => state.label,
);

/** Dims the page behind the sheet. */
export const ShortcutsSheetBackdrop = parts.Backdrop;

/** The sheet's title, the `label`, unless you fill its slot. */
export const ShortcutsSheetTitle = withDefault(
  parts.Title,
  "ShortcutsSheetTitle",
  ({ state }: { state: { label: string } }) => state.label,
);

/** Every group: its name, then each shortcut's words and keys, unless you fill its slot. */
export const ShortcutsSheetList = withDefault(
  parts.List,
  "ShortcutsSheetList",
  ({ state }: { state: { groups: ShortcutsSheetGroup[] } }) =>
    state.groups.map((group) =>
      h("div", { key: group.id, "data-shortcuts-sheet-group": "" }, [
        h("h3", { "data-shortcuts-sheet-group-label": "" }, group.label),
        h(
          "ul",
          { "data-shortcuts-sheet-entries": "" },
          group.entries.map((entry) =>
            h("li", { key: `${entry.keys} ${entry.description}`, "data-shortcuts-sheet-entry": "" }, [
              h("span", entry.description),
              h("kbd", { "data-kind-kbd": "", translate: "no" }, entry.hint),
            ]),
          ),
        ),
      ]),
    ),
);

/** What the sheet says when nothing is listed, the `emptyText`, unless you fill its slot. */
export const ShortcutsSheetEmpty = withDefault(
  parts.Empty,
  "ShortcutsSheetEmpty",
  ({ state }: { state: { text: string } }) => state.text,
);

/** Closes the sheet and returns focus to the trigger. "Done" (`labels.done`), unless you fill its slot. */
export const ShortcutsSheetClose = withDefault(
  parts.Close,
  "ShortcutsSheetClose",
  ({ state }: { state: { label: string } }) => state.label,
);

const DEFAULT_PANEL = () => [
  h(ShortcutsSheetTitle),
  h(ShortcutsSheetList),
  h(ShortcutsSheetEmpty),
  h(ShortcutsSheetClose),
];

/** The sheet: its title, the shortcuts and Done, unless you fill its slot. */
export const ShortcutsSheetContent = defineComponent({
  name: "ShortcutsSheetContent",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Content, attrs, {
        default: slots.default ?? DEFAULT_PANEL,
        // A sheet sits in a full-screen viewport, which renders only while the content presents as one.
        render: (scope: {
          props: Record<string, unknown>;
          state: { presentation: string };
          children: Component;
        }) => {
          const element = slots.render ? slots.render(scope) : h("div", scope.props, [h(scope.children)]);
          return [scope.state.presentation === "sheet" ? h(parts.Viewport, null, () => element) : element];
        },
      });
  },
}) as unknown as typeof parts.Content;

/**
 * A Keyboard shortcuts button whose dialog lists the page's shortcuts: every one registered with UI SDK's
 * `registerShortcut` with a `description`, grouped by `scope`, and the `items` you add. A default slot replaces the
 * trigger and the dialog.
 */
export const ShortcutsSheet = withDefault(
  withMessages(parts.Root, "ShortcutsSheetRoot"),
  "ShortcutsSheet",
  () => [h(ShortcutsSheetTrigger), h(ShortcutsSheetBackdrop), h(ShortcutsSheetContent)],
);
