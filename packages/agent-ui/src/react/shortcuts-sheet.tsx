"use client";

import { type ShortcutsSheetGroup, shortcutsSheetPrimitive } from "@kind-ui/agent-ui/core";
import { createParts, renderElement } from "@ui-sdk/react/primitive";
import type { ComponentProps } from "react";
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

export type ShortcutsSheetProps = ComponentProps<typeof parts.Root>;
export type ShortcutsSheetTriggerProps = ComponentProps<typeof parts.Trigger>;
export type ShortcutsSheetContentProps = ComponentProps<typeof parts.Content>;
export type ShortcutsSheetTitleProps = ComponentProps<typeof parts.Title>;
export type ShortcutsSheetListProps = ComponentProps<typeof parts.List>;
export type ShortcutsSheetEmptyProps = ComponentProps<typeof parts.Empty>;
export type ShortcutsSheetCloseProps = ComponentProps<typeof parts.Close>;
const DEFAULT_SHORTCUTS_SHEET_TRIGGER_CHILDREN: ShortcutsSheetTriggerProps["children"] = ({ label }) => label;

/** Opens the sheet. Its `label`, unless you pass children. */
export function ShortcutsSheetTrigger({
  children = DEFAULT_SHORTCUTS_SHEET_TRIGGER_CHILDREN,
  ...props
}: ShortcutsSheetTriggerProps) {
  return <parts.Trigger {...props}>{children}</parts.Trigger>;
}

/** Dims the page behind the sheet. */
export const ShortcutsSheetBackdrop = parts.Backdrop;
const DEFAULT_SHORTCUTS_SHEET_TITLE_CHILDREN: ShortcutsSheetTitleProps["children"] = ({ label }) => label;

/** The sheet's title, the `label`, unless you pass children. */
export function ShortcutsSheetTitle({
  children = DEFAULT_SHORTCUTS_SHEET_TITLE_CHILDREN,
  ...props
}: ShortcutsSheetTitleProps) {
  return <parts.Title {...props}>{children}</parts.Title>;
}

const GROUPS = ({ groups }: { groups: ShortcutsSheetGroup[] }) =>
  groups.map((group) => (
    <div key={group.id} data-shortcuts-sheet-group="">
      <h3 data-shortcuts-sheet-group-label="">{group.label}</h3>
      <ul data-shortcuts-sheet-entries="">
        {group.entries.map((entry) => (
          <li key={`${entry.keys} ${entry.description}`} data-shortcuts-sheet-entry="">
            <span>{entry.description}</span>
            <kbd data-kind-kbd="" translate="no">
              {entry.hint}
            </kbd>
          </li>
        ))}
      </ul>
    </div>
  ));

/** Every group: its name, then each shortcut's words and keys, unless you pass children. */
export function ShortcutsSheetList({ children = GROUPS, ...props }: ShortcutsSheetListProps) {
  return <parts.List {...props}>{children}</parts.List>;
}
const DEFAULT_SHORTCUTS_SHEET_EMPTY_CHILDREN: ShortcutsSheetEmptyProps["children"] = ({ text }) => text;

/** What the sheet says when nothing is listed, the `emptyText`, unless you pass children. */
export function ShortcutsSheetEmpty({
  children = DEFAULT_SHORTCUTS_SHEET_EMPTY_CHILDREN,
  ...props
}: ShortcutsSheetEmptyProps) {
  return <parts.Empty {...props}>{children}</parts.Empty>;
}

const DEFAULT_SHORTCUTS_SHEET_CLOSE_CHILDREN: ShortcutsSheetCloseProps["children"] = ({ label }) => label;

/** Closes the sheet and returns focus to the trigger. "Done" (`labels.done`), unless you pass children. */
export function ShortcutsSheetClose({
  children = DEFAULT_SHORTCUTS_SHEET_CLOSE_CHILDREN,
  ...props
}: ShortcutsSheetCloseProps) {
  return <parts.Close {...props}>{children}</parts.Close>;
}

const DEFAULT_PANEL = (
  <>
    <ShortcutsSheetTitle />
    <ShortcutsSheetList />
    <ShortcutsSheetEmpty />
    <ShortcutsSheetClose />
  </>
);

/** The sheet: its title, the shortcuts and Done, unless you pass children. */
export function ShortcutsSheetContent({
  children = DEFAULT_PANEL,
  render,
  ...props
}: ShortcutsSheetContentProps) {
  return (
    <parts.Content
      {...props}
      // A sheet sits in a full-screen viewport, which renders only while the content presents as one.
      render={(content, state) => {
        const element = renderElement("div", content, render, state);
        return state.presentation === "sheet" ? <parts.Viewport>{element}</parts.Viewport> : element;
      }}
    >
      {children}
    </parts.Content>
  );
}

// Shared, so an update doesn't render the default parts' wrappers again.
const DEFAULT_PARTS = (
  <>
    <ShortcutsSheetTrigger />
    <ShortcutsSheetBackdrop />
    <ShortcutsSheetContent />
  </>
);

const ShortcutsSheetRoot = withMessages(parts.Root);

/**
 * A Keyboard shortcuts button whose dialog lists the page's shortcuts: every one registered with UI SDK's
 * `registerShortcut` with a `description`, grouped by `scope`, and the `items` you add. Any `children` replace the
 * trigger and the dialog.
 */
export function ShortcutsSheet({ children = DEFAULT_PARTS, ...props }: ShortcutsSheetProps) {
  return <ShortcutsSheetRoot {...props}>{children}</ShortcutsSheetRoot>;
}
