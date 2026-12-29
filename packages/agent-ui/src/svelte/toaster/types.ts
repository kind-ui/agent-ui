import type { ToasterOptions } from "@kind-ui/agent-ui/core";
import type { ToastContent, ToastData, ToastRegion } from "@ui-sdk/svelte/toast";
import type { ComponentProps, Snippet } from "svelte";

type RegionProps = ComponentProps<typeof ToastRegion>;

// Not `Omit`, which would keep only the props' index signature.
export type ToasterProps = {
  [K in keyof RegionProps as K extends "children" | "toaster" | "shortcut" ? never : K]: RegionProps[K];
} & ToasterOptions & {
    /** What each toast shows in place of its title and description, like a progress bar or a link. */
    content?: Snippet<[ToastData<ToastContent>]> | undefined;
  };
