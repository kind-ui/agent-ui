import type { ComponentProps } from "svelte";
import { parts } from "./parts.js";
import Question from "./Question.svelte";
import QuestionByline from "./QuestionByline.svelte";
import QuestionChoices from "./QuestionChoices.svelte";
import QuestionDescription from "./QuestionDescription.svelte";
import QuestionError from "./QuestionError.svelte";
import QuestionField from "./QuestionField.svelte";
import QuestionItem from "./QuestionItem.svelte";
import QuestionItemDescription from "./QuestionItemDescription.svelte";
import QuestionItemError from "./QuestionItemError.svelte";
import QuestionNote from "./QuestionNote.svelte";
import QuestionPreview from "./QuestionPreview.svelte";
import QuestionProgress from "./QuestionProgress.svelte";
import QuestionPrompt from "./QuestionPrompt.svelte";
import QuestionSkip from "./QuestionSkip.svelte";
import QuestionStatus from "./QuestionStatus.svelte";
import QuestionSubmit from "./QuestionSubmit.svelte";
import QuestionSummary from "./QuestionSummary.svelte";
import QuestionText from "./QuestionText.svelte";

export {
  Question,
  QuestionByline,
  QuestionChoices,
  QuestionDescription,
  QuestionError,
  QuestionField,
  QuestionItem,
  QuestionItemDescription,
  QuestionItemError,
  QuestionNote,
  QuestionPreview,
  QuestionProgress,
  QuestionPrompt,
  QuestionSkip,
  QuestionStatus,
  QuestionSubmit,
  QuestionSummary,
  QuestionText,
};
export const QuestionActions = parts.Actions;
export const QuestionBack = parts.Back;
export const QuestionStatusIcon = parts.StatusIcon;
export const QuestionSummaryIcon = parts.SummaryIcon;

export type QuestionProps = ComponentProps<typeof Question>;
export type QuestionDescriptionProps = ComponentProps<typeof QuestionDescription>;
export type QuestionItemProps = ComponentProps<typeof QuestionItem>;
export type QuestionPromptProps = ComponentProps<typeof QuestionPrompt>;
export type QuestionItemDescriptionProps = ComponentProps<typeof QuestionItemDescription>;
export type QuestionItemErrorProps = ComponentProps<typeof QuestionItemError>;
export type QuestionChoicesProps = ComponentProps<typeof QuestionChoices>;
export type QuestionTextProps = ComponentProps<typeof QuestionText>;
export type QuestionFieldProps = ComponentProps<typeof QuestionField>;
export type QuestionSubmitProps = ComponentProps<typeof QuestionSubmit>;
export type QuestionSkipProps = ComponentProps<typeof QuestionSkip>;
export type QuestionStatusProps = ComponentProps<typeof QuestionStatus>;
export type QuestionErrorProps = ComponentProps<typeof QuestionError>;
export type QuestionSummaryProps = ComponentProps<typeof QuestionSummary>;
export type QuestionNoteProps = ComponentProps<typeof QuestionNote>;
export type QuestionPreviewProps = ComponentProps<typeof QuestionPreview>;
export type QuestionBylineProps = ComponentProps<typeof QuestionByline>;
