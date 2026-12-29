import type { ComponentProps } from "svelte";
import { header, parts } from "./parts.js";
import StepGroup from "./StepGroup.svelte";
import StepGroupHeader from "./StepGroupHeader.svelte";
import StepGroupHeaderMeta from "./StepGroupHeaderMeta.svelte";
import StepGroupHeaderTitle from "./StepGroupHeaderTitle.svelte";
import StepGroupMeta from "./StepGroupMeta.svelte";
import StepGroupTitle from "./StepGroupTitle.svelte";

export {
  StepGroup,
  StepGroupHeader,
  StepGroupHeaderMeta,
  StepGroupHeaderTitle,
  StepGroupMeta,
  StepGroupTitle,
};
export const StepGroupHeaderTrigger = header.Trigger;
/** The header's status mark. Leave it out for an icon of your own. */
export const StepGroupHeaderIcon = header.Icon;
/** The bare root, for arranging the parts yourself. */
export const StepGroupRoot = parts.Root;
export const StepGroupTrigger = parts.Trigger;
export const StepGroupIcon = parts.Icon;
export const StepGroupContent = parts.Content;
export const StepGroupChildren = parts.Children;
export const StepGroupViewport = parts.Viewport;
export const StepGroupRows = parts.Rows;
export const StepGroupRow = parts.Row;

export type StepGroupProps = ComponentProps<typeof StepGroup>;
export type StepGroupHeaderProps = ComponentProps<typeof StepGroupHeader>;
export type StepGroupTitleProps = ComponentProps<typeof StepGroupTitle>;
export type StepGroupMetaProps = ComponentProps<typeof StepGroupMeta>;
