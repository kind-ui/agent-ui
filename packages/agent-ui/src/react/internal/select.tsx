"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { withKindClass } from "./kind-class.js";

export const KindSelect = Select;
export const KindSelectLabel = withKindClass(
  SelectLabel,
  "text-[length:var(--kind-text-sm)]/[var(--kind-text-sm-leading)] font-medium text-[var(--kind-color-fg)] data-disabled:opacity-[var(--kind-disabled-opacity)]",
  "KindSelectLabel",
);
export const KindSelectTrigger = withKindClass(
  SelectTrigger,
  "inline-flex h-[var(--kind-trigger-height)] max-w-full items-center gap-1.5 rounded-[var(--kind-radius-full)] ps-3 pe-2.5 text-[length:var(--kind-text-md)]/5 font-medium text-[var(--kind-color-muted)] hover:bg-[var(--kind-color-hover)] hover:text-[var(--kind-color-fg)] data-open:bg-[var(--kind-color-selected)] data-open:text-[var(--kind-color-fg)] focus-visible:[outline:var(--kind-focus-ring)] focus-visible:[outline-offset:var(--kind-focus-offset)] data-disabled:cursor-not-allowed data-disabled:opacity-[var(--kind-disabled-opacity)] [&_svg]:size-[var(--kind-icon-size)] [&_svg]:shrink-0 after:ms-0.5 after:size-1.5 after:shrink-0 after:-translate-y-0.5 after:rotate-45 after:border-r-[1.5px] after:border-b-[1.5px] after:border-current",
  "KindSelectTrigger",
);
export const KindSelectValue = withKindClass(SelectValue, "min-w-0 truncate", "KindSelectValue");
export const KindSelectContent = withKindClass(
  SelectContent,
  "z-50 max-h-[var(--available-height)] min-w-[max(var(--anchor-width),10rem)] overflow-y-auto rounded-[var(--kind-popup-radius)] bg-[var(--kind-color-raised)] p-[var(--kind-popup-padding)] text-[length:var(--kind-text-sm)]/[var(--kind-text-sm-leading)] text-[var(--kind-color-fg)] shadow-[var(--kind-shadow-popover)] outline-hidden data-[presentation=sheet]:w-full data-[presentation=sheet]:max-w-none data-[presentation=sheet]:rounded-b-none data-[presentation=sheet]:pb-[max(0.5rem,env(safe-area-inset-bottom))]",
  "KindSelectContent",
);
export const KindSelectItem = withKindClass(
  SelectItem,
  "flex cursor-default select-none items-center gap-2 rounded-[var(--kind-radius-md)] min-h-[var(--kind-menu-row-height)] px-2.5 py-[calc((var(--kind-menu-row-height)_-_1.25rem)/2)] outline-hidden data-highlighted:bg-[var(--kind-color-selected)] data-disabled:opacity-[var(--kind-disabled-opacity)]",
  "KindSelectItem",
);
export const KindSelectItemIndicator = withKindClass(
  SelectItemIndicator,
  "ms-auto inline-flex h-5 w-4 shrink-0 items-center justify-center text-[var(--kind-color-accent)] [&_svg]:size-4",
  "KindSelectItemIndicator",
);
