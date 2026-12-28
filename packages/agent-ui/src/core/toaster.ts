import type { ToastOptions, ToastRegionOptions } from "@ui-sdk/core/toast";
import type { Label, LabelDefinition, LabelOptions } from "./messages.js";
import type { MotionMode } from "./motion/index.js";

export type ToasterMessages = { dismiss: Label };
export const TOASTER_MESSAGES: LabelDefinition<ToasterMessages> = {
  name: "toaster",
  defaults: { dismiss: "Dismiss" },
};

/** The part of a UI SDK toast queue (`toast`, or `createToaster()`) that components raise toasts into. */
export type ToastQueue = ((message: string, options?: ToastOptions<string>) => string) & {
  dismiss(id?: string): void;
};

/** The Toaster is UI SDK's `ToastRegion` with Kind's styles, so these are the region's options and `motion`. */
export type ToasterOptions = Pick<
  ToastRegionOptions,
  "toaster" | "side" | "align" | "maxVisible" | "expanded" | "shortcut" | "pendingAnnouncement"
> &
  LabelOptions<ToasterMessages> & {
    /**
     * `"reduced"` only fades, `"none"` doesn't animate, and `"auto"` follows `prefers-reduced-motion`.
     * @default "auto"
     */
    motion?: MotionMode;
  };
