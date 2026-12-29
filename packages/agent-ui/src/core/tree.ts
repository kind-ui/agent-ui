import { type TreeItemData, treeDataNodes, treeFromPaths } from "@ui-sdk/core";
import type { FileTreeEntry } from "../types/index.js";

/** Every folder a path is inside: `a/b/c.ts` is inside `a` and `a/b`. */
export const parentFolders = (path: string): string[] => {
  const parts = path.split("/").slice(0, -1);
  return parts.map((_, index) => parts.slice(0, index + 1).join("/"));
};

/**
 * Tree data from file tree entries, through UI SDK's `treeFromPaths`: a file's value is its path, and a folder's is
 * its path without the trailing `/`. A file whose path is also a folder of another entry is left out, so no two
 * items share a value. Paths are relative: `treeFromPaths` drops a leading `/` below the top level.
 */
export const pathItems = (entries: readonly FileTreeEntry[]): TreeItemData[] => {
  const paths = entries.map((entry) => entry.path);
  const folders = new Set(paths.flatMap(parentFolders));
  return treeFromPaths(paths.filter((path) => !folders.has(path)));
};

/** Every value in tree data, parents before children, split into branches and leaves. */
export const treeValues = (items: readonly TreeItemData[]): { branches: string[]; leaves: string[] } => {
  const branches: string[] = [];
  const leaves: string[] = [];
  for (const node of treeDataNodes(items)) {
    (node.branch ? branches : leaves).push(node.key);
  }
  return { branches, leaves };
};

/**
 * Tree data with each chain of folders that hold only one folder joined into one row, as editors show `src/lib`:
 * the row's value is the innermost folder's path and its label the joined names. `aliases` maps each folder joined
 * away to the row that holds it. A folder with no children yet stays its own row, since what it holds isn't known.
 */
export const compactFolders = (
  items: readonly TreeItemData[],
): { items: TreeItemData[]; aliases: Map<string, string> } => {
  const aliases = new Map<string, string>();
  const compact = (level: readonly TreeItemData[]): TreeItemData[] =>
    level.map((item) => {
      if (!item.children) return item;
      let row = item;
      const joined: string[] = [];
      for (let only = row.children?.[0]; row.children?.length === 1 && only?.children?.length; ) {
        joined.push(row.value);
        row = { ...only, label: `${row.label}/${only.label}` };
        only = row.children?.[0];
      }
      for (const path of joined) aliases.set(path, row.value);
      const children = compact(row.children ?? []);
      return { ...row, children };
    });
  return { items: compact(items), aliases };
};
