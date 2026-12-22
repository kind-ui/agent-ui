"use client";

import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { withKindClass } from "./kind-class.js";

export const KindTabs = withKindClass(
  Tabs,
  "flex flex-col gap-3 data-[orientation=vertical]:flex-row",
  "KindTabs",
);
export const KindTabsList = withKindClass(
  TabsList,
  "inline-flex items-center gap-0.5 self-start data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch",
  "KindTabsList",
);
export const KindTabsTab = withKindClass(
  TabsTab,
  "inline-flex h-[var(--kind-control-height-sm)] items-center justify-center gap-1.5 rounded-[var(--kind-radius-full)] px-3 text-[length:var(--kind-text-sm)]/[var(--kind-text-sm-leading)] font-medium whitespace-nowrap text-[var(--kind-color-muted)] outline-hidden hover:bg-[var(--kind-color-hover)] hover:text-[var(--kind-color-fg)] focus-visible:[outline:var(--kind-focus-ring)] focus-visible:[outline-offset:var(--kind-focus-offset)] data-selected:bg-[var(--kind-color-selected)] data-selected:text-[var(--kind-color-fg)] data-disabled:cursor-not-allowed data-disabled:opacity-[var(--kind-disabled-opacity)]",
  "KindTabsTab",
);
export const KindTabsPanel = withKindClass(
  TabsPanel,
  "rounded-[var(--kind-radius-md)] text-[length:var(--kind-text-md)]/5 text-[var(--kind-color-fg)] outline-hidden focus-visible:[outline:var(--kind-focus-ring)] focus-visible:[outline-offset:var(--kind-focus-offset)]",
  "KindTabsPanel",
);
