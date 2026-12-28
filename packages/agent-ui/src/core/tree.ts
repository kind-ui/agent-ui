import { type TreeItemData, treeDataNodes } from "@ui-sdk/core";
import type { FileTreeEntry } from "../types/index.js";

/** Every folder a path is inside: `a/b/c.ts` is inside `a` and `a/b`. */
export const parentFolders = (path: string): string[] => {
  const parts = path.split("/").slice(0, -1);
  return parts.map((_, index) => parts.slice(0, index + 1).join("/"));
};

interface Folder {
  value: string;
  children: TreeItemData[];
  files: TreeItemData[];
  values: Set<string>;
}

/**
 * A tree of paths, folders first. A file's value is its path, a folder's its
 * path without the trailing `/`; a file whose path is also a folder of another
 * entry is left out. Paths are relative: a leading `/` is dropped below the top
 * level. The items are UI SDK `treeFromPaths`'s, which compares each file with
 * every sibling, too slow for a folder of thousands.
 */
export const pathItems = (entries: readonly FileTreeEntry[]): TreeItemData[] => {
  const paths = entries.map((entry) => entry.path);
  const parents = new Set<string>();
  for (const path of paths) {
    let slash = path.lastIndexOf("/");
    while (slash !== -1) {
      const parent = path.slice(0, slash);
      if (parents.has(parent)) break;
      parents.add(parent);
      slash = parent.lastIndexOf("/");
    }
  }
  const folders: Folder[] = [];
  const foldersByPath = new Map<string, Folder>();
  const addFolder = (value: string): Folder => {
    const folder: Folder = { value, children: [], files: [], values: new Set() };
    folders.push(folder);
    return folder;
  };
  const top = addFolder("");
  const folderAt = (path: string): Folder => {
    const known = foldersByPath.get(path);
    if (known) return known;
    const slash = path.lastIndexOf("/");
    const parent = slash === -1 ? top : folderAt(path.slice(0, slash));
    const label = path.slice(slash + 1);
    const value = parent.value ? `${parent.value}/${label}` : label;
    let folder = foldersByPath.get(value);
    if (!folder) {
      folder = addFolder(value);
      foldersByPath.set(value, folder);
      parent.children.push({ value, label, children: folder.children });
      parent.values.add(value);
    }
    foldersByPath.set(path, folder);
    return folder;
  };
  for (const path of paths) {
    if (parents.has(path)) continue;
    const slash = path.lastIndexOf("/");
    const folder = slash === -1 ? top : folderAt(path.slice(0, slash));
    const label = path.slice(slash + 1);
    if (!label) continue;
    const value = folder.value ? `${folder.value}/${label}` : label;
    if (folder.values.has(value)) continue;
    folder.values.add(value);
    folder.files.push({ value, label });
  }
  for (const { children, files } of folders) for (const file of files) children.push(file);
  return top.children;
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
