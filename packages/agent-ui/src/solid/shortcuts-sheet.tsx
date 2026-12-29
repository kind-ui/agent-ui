import { type ShortcutsSheetGroup, shortcutsSheetPrimitive } from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { For, omit, Show } from "solid-js";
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

export type ShortcutsSheetProps = Omit<ComponentProps<typeof parts.Root>, "children"> & {
  children?: JSX.Element;
};
export type ShortcutsSheetTriggerProps = ComponentProps<typeof parts.Trigger>;
export type ShortcutsSheetContentProps = ComponentProps<typeof parts.Content>;
export type ShortcutsSheetTitleProps = ComponentProps<typeof parts.Title>;
export type ShortcutsSheetListProps = ComponentProps<typeof parts.List>;
export type ShortcutsSheetEmptyProps = ComponentProps<typeof parts.Empty>;
export type ShortcutsSheetCloseProps = ComponentProps<typeof parts.Close>;

/** Opens the sheet. Its `label`, unless you pass children. */
export function ShortcutsSheetTrigger(props: ShortcutsSheetTriggerProps) {
  return (
    <parts.Trigger {...omit(props, "children")}>
      {props.children ?? ((state: { label: string }) => state.label)}
    </parts.Trigger>
  );
}

/** Dims the page behind the sheet. */
export const ShortcutsSheetBackdrop = parts.Backdrop;

/** The sheet's title, the `label`, unless you pass children. */
export function ShortcutsSheetTitle(props: ShortcutsSheetTitleProps) {
  return (
    <parts.Title {...omit(props, "children")}>
      {props.children ?? ((state: { label: string }) => state.label)}
    </parts.Title>
  );
}

const groupsList = (state: { groups: ShortcutsSheetGroup[] }) => (
  <For each={state.groups} keyed={(group) => group.id}>
    {(group) => (
      <div data-shortcuts-sheet-group="">
        <h3 data-shortcuts-sheet-group-label="">{group().label}</h3>
        <ul data-shortcuts-sheet-entries="">
          <For each={group().entries} keyed={(entry) => `${entry.keys} ${entry.description}`}>
            {(entry) => (
              <li data-shortcuts-sheet-entry="">
                <span>{entry().description}</span>
                <kbd data-kind-kbd="" translate="no">
                  {entry().hint}
                </kbd>
              </li>
            )}
          </For>
        </ul>
      </div>
    )}
  </For>
);

/** Every group: its name, then each shortcut's words and keys, unless you pass children. */
export function ShortcutsSheetList(props: ShortcutsSheetListProps) {
  return <parts.List {...omit(props, "children")}>{props.children ?? groupsList}</parts.List>;
}

/** What the sheet says when nothing is listed, the `emptyText`, unless you pass children. */
export function ShortcutsSheetEmpty(props: ShortcutsSheetEmptyProps) {
  return (
    <parts.Empty {...omit(props, "children")}>
      {props.children ?? ((state: { text: string }) => state.text)}
    </parts.Empty>
  );
}

/** Closes the sheet and returns focus to the trigger. "Done" (`labels.done`), unless you pass children. */
export function ShortcutsSheetClose(props: ShortcutsSheetCloseProps) {
  return (
    <parts.Close {...omit(props, "children")}>
      {props.children ?? ((state: { label: string }) => state.label)}
    </parts.Close>
  );
}

type Render = (props: Record<string, unknown>, state: { presentation?: string }) => JSX.Element;

/** The sheet: its title, the shortcuts and Done, unless you pass children. */
export function ShortcutsSheetContent(props: ShortcutsSheetContentProps) {
  const render = (content: Record<string, unknown>, state: { presentation?: string }) => {
    const element = () => {
      const own = props.render as Render | undefined;
      return own ? own(content, state) : <div {...content} />;
    };
    // A sheet sits in a full-screen viewport, which renders only while the content presents as one.
    return (
      <Show when={state.presentation === "sheet"} fallback={element()}>
        <parts.Viewport>{element()}</parts.Viewport>
      </Show>
    );
  };
  return (
    <parts.Content
      {...omit(props, "children", "render")}
      render={render as ShortcutsSheetContentProps["render"]}
    >
      {props.children ?? (
        <>
          <ShortcutsSheetTitle />
          <ShortcutsSheetList />
          <ShortcutsSheetEmpty />
          <ShortcutsSheetClose />
        </>
      )}
    </parts.Content>
  );
}

const ShortcutsSheetRoot = withMessages(parts.Root);

/**
 * A Keyboard shortcuts button whose dialog lists the page's shortcuts: every one registered with UI SDK's
 * `registerShortcut` with a `description`, grouped by `scope`, and the `items` you add. Any `children` replace the
 * trigger and the dialog.
 */
export function ShortcutsSheet(props: ShortcutsSheetProps) {
  return (
    <ShortcutsSheetRoot {...omit(props, "children")}>
      {props.children ?? (
        <>
          <ShortcutsSheetTrigger />
          <ShortcutsSheetBackdrop />
          <ShortcutsSheetContent />
        </>
      )}
    </ShortcutsSheetRoot>
  );
}
