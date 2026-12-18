import type { ComponentProps } from "svelte";
import ChangeReview from "./ChangeReview.svelte";
import ChangeReviewDiff from "./ChangeReviewDiff.svelte";
import ChangeReviewList from "./ChangeReviewList.svelte";
import { parts } from "./parts.js";

/**
 * Holds the selected file, keyed by its path in `value`. When `]` or `[` replaces it while focus is inside, focus
 * moves to the new file's row.
 */
export const ChangeReviewFile = parts.File;

export { ChangeReview, ChangeReviewDiff, ChangeReviewList };

export type ChangeReviewProps = ComponentProps<typeof ChangeReview>;
export type ChangeReviewListProps = ComponentProps<typeof ChangeReviewList>;
export type ChangeReviewDiffProps = ComponentProps<typeof ChangeReviewDiff>;
