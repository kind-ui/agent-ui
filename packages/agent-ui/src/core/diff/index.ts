export type {
  DiffCommentDetails,
  DiffCommentDraft,
  DiffCommentView,
  DiffComposerView,
  DiffResolveTarget,
  DiffSelection,
  DiffThreadView,
} from "./comments.js";
export {
  type DiffActionDetails,
  type DiffApi,
  type DiffColumn,
  type DiffComposerInputState,
  type DiffOpenReason,
  type DiffOptions,
  type DiffPlace,
  type DiffPrimitive,
  type DiffState,
  type DiffTarget,
  type DiffViewReason,
  type DiffWindow,
  diffPrimitive,
} from "./diff.js";
export { type DiffPiece, type DiffRow, type DiffRows, type DiffWord, diffRows } from "./rows.js";
export type { DiffAnchor, DiffLineView, DiffTableRow, DiffView } from "./table.js";
export {
  type DiffAction,
  type DiffChangeView,
  type DiffFileView,
  type DiffSummaryView,
  diffCounts,
  diffCountsName,
} from "./view.js";
