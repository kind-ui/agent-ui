import type { ComponentProps } from "svelte";
import { parts } from "./parts.js";
import ThreadList from "./ThreadList.svelte";
import ThreadListDialog from "./ThreadListDialog.svelte";
import ThreadListDialogCancel from "./ThreadListDialogCancel.svelte";
import ThreadListDialogDelete from "./ThreadListDialogDelete.svelte";
import ThreadListDialogError from "./ThreadListDialogError.svelte";
import ThreadListEmpty from "./ThreadListEmpty.svelte";
import ThreadListEnd from "./ThreadListEnd.svelte";
import ThreadListFold from "./ThreadListFold.svelte";
import ThreadListGrid from "./ThreadListGrid.svelte";
import ThreadListHeading from "./ThreadListHeading.svelte";
import ThreadListInstructions from "./ThreadListInstructions.svelte";
import ThreadListLink from "./ThreadListLink.svelte";
import ThreadListMenu from "./ThreadListMenu.svelte";
import ThreadListMenuContent from "./ThreadListMenuContent.svelte";
import ThreadListNew from "./ThreadListNew.svelte";
import ThreadListPreview from "./ThreadListPreview.svelte";
import ThreadListPreviewCard from "./ThreadListPreviewCard.svelte";
import ThreadListRetry from "./ThreadListRetry.svelte";
import ThreadListRow from "./ThreadListRow.svelte";

/** Scrolls the rows, of which it renders only those in view. Holds a `ThreadListGrid` and a `ThreadListEnd`. */
export const ThreadListViewport = parts.Viewport;

/** A group's virtualized rows, keyed by its heading row key. */
export const ThreadListGroup = parts.Group;
/** A heading row without default contents. */
export const ThreadListHeadingRoot = parts.Heading;
/** The heading's row header, which holds its toggle. */
export const ThreadListHeadingCell = parts.HeadingCell;
/** Expands or collapses the group named by its heading row key. */
export const ThreadListGroupToggle = parts.HeadingToggle;

export {
  ThreadList,
  ThreadListDialog,
  ThreadListDialogCancel,
  ThreadListDialogDelete,
  ThreadListDialogError,
  ThreadListEmpty,
  ThreadListEnd,
  ThreadListFold,
  ThreadListGrid,
  ThreadListHeading,
  ThreadListInstructions,
  ThreadListLink,
  ThreadListMenu,
  ThreadListMenuContent,
  ThreadListNew,
  ThreadListPreview,
  ThreadListPreviewCard,
  ThreadListRetry,
  ThreadListRow,
};
export type ThreadListProps = ComponentProps<typeof ThreadList>;
export type ThreadListNewProps = ComponentProps<typeof ThreadListNew>;
export type ThreadListEmptyProps = ComponentProps<typeof ThreadListEmpty>;
export type ThreadListGridProps = ComponentProps<typeof ThreadListGrid>;
export type ThreadListHeadingProps = ComponentProps<typeof ThreadListHeading>;
export type ThreadListGroupToggleProps = ComponentProps<typeof ThreadListGroupToggle>;
export type ThreadListFoldProps = ComponentProps<typeof ThreadListFold>;
export type ThreadListRowProps = ComponentProps<typeof ThreadListRow>;
export type ThreadListLinkProps = ComponentProps<typeof ThreadListLink>;
export type ThreadListMenuProps = ComponentProps<typeof ThreadListMenu>;
export type ThreadListMenuContentProps = ComponentProps<typeof ThreadListMenuContent>;
export type ThreadListDialogProps = ComponentProps<typeof ThreadListDialog>;
export type ThreadListDialogErrorProps = ComponentProps<typeof ThreadListDialogError>;
export type ThreadListDialogCancelProps = ComponentProps<typeof ThreadListDialogCancel>;
export type ThreadListDialogDeleteProps = ComponentProps<typeof ThreadListDialogDelete>;
export type ThreadListEndProps = ComponentProps<typeof ThreadListEnd>;
export type ThreadListInstructionsProps = ComponentProps<typeof ThreadListInstructions>;
export type ThreadListPreviewProps = ComponentProps<typeof ThreadListPreview>;
export type ThreadListPreviewCardProps = ComponentProps<typeof ThreadListPreviewCard>;
export type ThreadListRetryProps = ComponentProps<typeof ThreadListRetry>;
