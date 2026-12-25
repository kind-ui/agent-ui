import type { ComponentProps } from "svelte";
import { parts } from "./parts.js";
import ShortcutsSheet from "./ShortcutsSheet.svelte";
import ShortcutsSheetClose from "./ShortcutsSheetClose.svelte";
import ShortcutsSheetContent from "./ShortcutsSheetContent.svelte";
import ShortcutsSheetEmpty from "./ShortcutsSheetEmpty.svelte";
import ShortcutsSheetList from "./ShortcutsSheetList.svelte";
import ShortcutsSheetTitle from "./ShortcutsSheetTitle.svelte";
import ShortcutsSheetTrigger from "./ShortcutsSheetTrigger.svelte";

export {
  ShortcutsSheet,
  ShortcutsSheetClose,
  ShortcutsSheetContent,
  ShortcutsSheetEmpty,
  ShortcutsSheetList,
  ShortcutsSheetTitle,
  ShortcutsSheetTrigger,
};
/** Dims the page behind the sheet. */
export const ShortcutsSheetBackdrop = parts.Backdrop;
export type ShortcutsSheetProps = ComponentProps<typeof ShortcutsSheet>;
export type ShortcutsSheetTriggerProps = ComponentProps<typeof ShortcutsSheetTrigger>;
export type ShortcutsSheetContentProps = ComponentProps<typeof ShortcutsSheetContent>;
export type ShortcutsSheetTitleProps = ComponentProps<typeof ShortcutsSheetTitle>;
export type ShortcutsSheetListProps = ComponentProps<typeof ShortcutsSheetList>;
export type ShortcutsSheetEmptyProps = ComponentProps<typeof ShortcutsSheetEmpty>;
export type ShortcutsSheetCloseProps = ComponentProps<typeof ShortcutsSheetClose>;
