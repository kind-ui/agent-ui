import type { Label, LabelDefinition } from "../messages.js";

/** File Tree's words (`messages.fileTree`). */
export type FileTreeMessages = {
  /** Names the tree, unless `label` is set. */
  label: Label;
  /** A file's added lines, for assistive technology. Gets `{count}`. */
  additions: Label<{ count: number }>;
  /** A file's removed lines, for assistive technology. Gets `{count}`. */
  deletions: Label<{ count: number }>;
  /** How a change touched a file, which its badge's letter stands for. */
  added: Label;
  modified: Label;
  deleted: Label;
  renamed: Label;
};

export const FILE_TREE_MESSAGES: LabelDefinition<FileTreeMessages> = {
  name: "fileTree",
  defaults: {
    label: "Files",
    additions: { one: "{count} addition", other: "{count} additions" },
    deletions: { one: "{count} deletion", other: "{count} deletions" },
    added: "added",
    modified: "modified",
    deleted: "deleted",
    renamed: "renamed",
  },
};
