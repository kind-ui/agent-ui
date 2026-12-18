import type { ComponentProps } from "svelte";
import ChangeReview from "./ChangeReview.svelte";
import ChangeReviewBody from "./ChangeReviewBody.svelte";
import ChangeReviewCounts from "./ChangeReviewCounts.svelte";
import ChangeReviewDiff from "./ChangeReviewDiff.svelte";
import ChangeReviewHeader from "./ChangeReviewHeader.svelte";
import ChangeReviewList from "./ChangeReviewList.svelte";
import ChangeReviewTitle from "./ChangeReviewTitle.svelte";
import ChangeReviewTrigger from "./ChangeReviewTrigger.svelte";
import { parts } from "./parts.js";

/**
 * Holds the selected file, keyed by its path in `value`. When `]` or `[` replaces it while focus is inside, focus
 * moves to the new file's row.
 */
export const ChangeReviewFile = parts.File;

export {
  ChangeReview,
  ChangeReviewBody,
  ChangeReviewCounts,
  ChangeReviewDiff,
  ChangeReviewHeader,
  ChangeReviewList,
  ChangeReviewTitle,
  ChangeReviewTrigger,
};

export type ChangeReviewProps = ComponentProps<typeof ChangeReview>;
export type ChangeReviewHeaderProps = ComponentProps<typeof ChangeReviewHeader>;
export type ChangeReviewTitleProps = ComponentProps<typeof ChangeReviewTitle>;
export type ChangeReviewCountsProps = ComponentProps<typeof ChangeReviewCounts>;
export type ChangeReviewTriggerProps = ComponentProps<typeof ChangeReviewTrigger>;
export type ChangeReviewBodyProps = ComponentProps<typeof ChangeReviewBody>;
export type ChangeReviewListProps = ComponentProps<typeof ChangeReviewList>;
export type ChangeReviewDiffProps = ComponentProps<typeof ChangeReviewDiff>;
