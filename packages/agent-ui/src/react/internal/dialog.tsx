"use client";

import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { withKindClass } from "./kind-class.js";

const button =
  "inline-flex h-[var(--kind-control-height)] items-center justify-center gap-1.5 rounded-[var(--kind-radius-full)] px-3.5 text-[length:var(--kind-text-md)]/5 font-medium text-[var(--kind-color-fg)] hover:bg-[var(--kind-color-hover)] focus-visible:[outline:var(--kind-focus-ring)] focus-visible:[outline-offset:var(--kind-focus-offset)] data-disabled:cursor-not-allowed data-disabled:opacity-[var(--kind-disabled-opacity)] data-pending:cursor-wait active:bg-[var(--kind-color-pressed)]";

export const KindDialog = Dialog;
export const KindDialogTrigger = withKindClass(
  DialogTrigger,
  `${button} data-open:bg-[var(--kind-color-selected)]`,
  "KindDialogTrigger",
);
export const KindDialogBackdrop = withKindClass(
  DialogBackdrop,
  "fixed inset-0 z-50 bg-[var(--kind-color-scrim)] backdrop-blur-[var(--kind-scrim-blur)]",
  "KindDialogBackdrop",
);
export const KindDialogContent = withKindClass(
  DialogContent,
  "fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100%-2rem))] flex-col gap-2 overflow-y-auto rounded-[var(--kind-dialog-radius)] bg-[var(--kind-color-raised)] p-6 text-[length:var(--kind-text-md)]/5 text-[var(--kind-color-fg)] shadow-[var(--kind-shadow-dialog)] outline-hidden",
  "KindDialogContent",
);
export const KindDialogTitle = withKindClass(
  DialogTitle,
  "m-0 text-[length:var(--kind-text-xl)] font-semibold leading-6",
  "KindDialogTitle",
);
export const KindDialogDescription = withKindClass(
  DialogDescription,
  "m-0 text-[var(--kind-color-muted)]",
  "KindDialogDescription",
);
export const KindDialogClose = withKindClass(DialogClose, `${button} self-end`, "KindDialogClose");
