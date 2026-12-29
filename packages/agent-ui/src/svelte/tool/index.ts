import type { ComponentProps } from "svelte";
import { parts } from "./parts.js";
import Tool from "./Tool.svelte";
import ToolApproval from "./ToolApproval.svelte";
import ToolCommand from "./ToolCommand.svelte";
import ToolCommandToggle from "./ToolCommandToggle.svelte";
import ToolDetail from "./ToolDetail.svelte";
import ToolError from "./ToolError.svelte";
import ToolFileChanges from "./ToolFileChanges.svelte";
import ToolInput from "./ToolInput.svelte";
import ToolMeta from "./ToolMeta.svelte";
import ToolOutput from "./ToolOutput.svelte";
import ToolResults from "./ToolResults.svelte";
import ToolRetry from "./ToolRetry.svelte";
import ToolTitle from "./ToolTitle.svelte";

export type { ToolInputRenderer, ToolResultRenderer, ToolResultRendererEntry } from "./results.js";
export {
  Tool,
  ToolApproval,
  ToolCommand,
  ToolCommandToggle,
  ToolDetail,
  ToolError,
  ToolFileChanges,
  ToolInput,
  ToolMeta,
  ToolOutput,
  ToolResults,
  ToolRetry,
  ToolTitle,
};
export const ToolTrigger = parts.Trigger;
export const ToolIcon = parts.Icon;
export const ToolContent = parts.Content;
export const ToolInputCopy = parts.InputCopy;
export const ToolOutputCopy = parts.OutputCopy;
export const ToolTitleLink = parts.TitleLink;

export type ToolProps = ComponentProps<typeof Tool>;
export type ToolTitleProps = ComponentProps<typeof ToolTitle>;
export type ToolDetailProps = ComponentProps<typeof ToolDetail>;
export type ToolApprovalProps = ComponentProps<typeof ToolApproval>;
export type ToolInputProps = ComponentProps<typeof ToolInput>;
export type ToolOutputProps = ComponentProps<typeof ToolOutput>;
export type ToolResultsProps = ComponentProps<typeof ToolResults>;
export type ToolMetaProps = ComponentProps<typeof ToolMeta>;
export type ToolFileChangesProps = ComponentProps<typeof ToolFileChanges>;
export type ToolErrorProps = ComponentProps<typeof ToolError>;
export type ToolRetryProps = ComponentProps<typeof ToolRetry>;
