import type { ComponentProps } from "svelte";
import Confirmation from "./Confirmation.svelte";
import ConfirmationAlways from "./ConfirmationAlways.svelte";
import ConfirmationApprove from "./ConfirmationApprove.svelte";
import ConfirmationByline from "./ConfirmationByline.svelte";
import ConfirmationCancel from "./ConfirmationCancel.svelte";
import ConfirmationDeny from "./ConfirmationDeny.svelte";
import ConfirmationDetail from "./ConfirmationDetail.svelte";
import ConfirmationError from "./ConfirmationError.svelte";
import ConfirmationMeta from "./ConfirmationMeta.svelte";
import ConfirmationNote from "./ConfirmationNote.svelte";
import ConfirmationOption from "./ConfirmationOption.svelte";
import ConfirmationOutcome from "./ConfirmationOutcome.svelte";
import ConfirmationOverflow from "./ConfirmationOverflow.svelte";
import ConfirmationReason from "./ConfirmationReason.svelte";
import ConfirmationRisk from "./ConfirmationRisk.svelte";
import ConfirmationTitle from "./ConfirmationTitle.svelte";
import { parts } from "./parts.js";

export {
  Confirmation,
  ConfirmationAlways,
  ConfirmationApprove,
  ConfirmationByline,
  ConfirmationCancel,
  ConfirmationDeny,
  ConfirmationDetail,
  ConfirmationError,
  ConfirmationMeta,
  ConfirmationNote,
  ConfirmationOption,
  ConfirmationOutcome,
  ConfirmationOverflow,
  ConfirmationReason,
  ConfirmationRisk,
  ConfirmationTitle,
};
export const ConfirmationChoices = parts.Choices;
export const ConfirmationBody = parts.Body;
export const ConfirmationOutcomeIcon = parts.OutcomeIcon;
export const ConfirmationRiskIcon = parts.RiskIcon;

export type ConfirmationProps = ComponentProps<typeof Confirmation>;
export type ConfirmationTitleProps = ComponentProps<typeof ConfirmationTitle>;
export type ConfirmationMetaProps = ComponentProps<typeof ConfirmationMeta>;
export type ConfirmationRiskProps = ComponentProps<typeof ConfirmationRisk>;
export type ConfirmationReasonProps = ComponentProps<typeof ConfirmationReason>;
export type ConfirmationApproveProps = ComponentProps<typeof ConfirmationApprove>;
export type ConfirmationAlwaysProps = ComponentProps<typeof ConfirmationAlways>;
export type ConfirmationDenyProps = ComponentProps<typeof ConfirmationDeny>;
export type ConfirmationCancelProps = ComponentProps<typeof ConfirmationCancel>;
export type ConfirmationErrorProps = ComponentProps<typeof ConfirmationError>;
export type ConfirmationDetailProps = ComponentProps<typeof ConfirmationDetail>;
export type ConfirmationOutcomeProps = ComponentProps<typeof ConfirmationOutcome>;
export type ConfirmationNoteProps = ComponentProps<typeof ConfirmationNote>;
export type ConfirmationBylineProps = ComponentProps<typeof ConfirmationByline>;
export type ConfirmationOptionProps = ComponentProps<typeof ConfirmationOption>;
