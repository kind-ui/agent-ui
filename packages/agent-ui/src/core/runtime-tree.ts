import type {
  BackendMessage,
  Message,
  RuntimeDraft,
  StoredTree,
  UploadedAttachment,
} from "../types/index.js";

/** A message in the tree. `id` is unique in the tree; `message.id` is the backend's, shared by an old version. */
export interface TreeNode<Native = unknown> {
  id: string;
  parentId: string | null;
  native: Native;
  message: Message;
}

/** Where a message sits among its siblings, for Message's `branchIndex` and `branchCount`. */
export interface TreeBranch {
  index: number;
  count: number;
}

export interface MessageTreeSnapshot<Native = unknown> {
  head: string | null;
  /** The chosen child at each level, from the root to `head`. */
  path: readonly TreeNode<Native>[];
  /** By `message.id`, for path messages that have siblings. */
  branches: Readonly<Record<string, TreeBranch>>;
}

/** The history to hand `setHistory` before an edit's send or a regenerate, and the new sibling's parent. */
export interface TreePlan<Native = unknown> {
  parentId: string | null;
  history: Native[];
}

export interface MessageTree<Native = unknown> {
  get(): MessageTreeSnapshot<Native>;
  node(id: string): TreeNode<Native> | undefined;
  /**
   * Walks the backend's linear history against the path. Equal ids update in place; the backend's rest after the
   * first differing id becomes a sibling branch. A user message changed under its id keeps its old version as
   * `<id>:<n>`, unless its id is `live` (in the run in flight).
   */
  reconcile(
    messages: readonly BackendMessage<Native>[],
    options?: { live?: ReadonlySet<string> },
  ): MessageTreeSnapshot<Native>;
  /** Editing a user message on the path: the history up to its parent. */
  planEdit(messageId: string): TreePlan<Native> | undefined;
  /** Regenerating an assistant message on the path: the history through its parent. */
  planRegenerate(messageId: string): TreePlan<Native> | undefined;
  /** Picks a sibling of a path message, follows the last chosen child to a leaf, and returns the new path. */
  switchBranch(messageId: string, index: number): Native[] | undefined;
  /** Moves `head` to a user message's parent and returns its text and files. The dropped turns stay a branch. */
  rewind(messageId: string): { history: Native[]; draft: RuntimeDraft } | undefined;
  export(): StoredTree<Native>;
  /** Replaces the tree. Throws, keeping the tree, when a node comes before its parent or `head` is missing. */
  import(tree: StoredTree<Native>, toMessage: (native: Native) => Message): void;
}

const sameParts = (a: Message, b: Message) => a === b || JSON.stringify(a.parts) === JSON.stringify(b.parts);

/** Every message a thread has seen, as a tree. Pure: it returns paths and never calls a backend. */
export function createMessageTree<Native = unknown>(): MessageTree<Native> {
  let nodes = new Map<string, TreeNode<Native>>();
  let children = new Map<string | null, string[]>();
  let chosen = new Map<string | null, string>();
  let head: string | null = null;
  let snapshot: MessageTreeSnapshot<Native> = { head: null, path: [], branches: {} };

  // Every id and parent read here comes from the tree's own lists, so its node and siblings exist.
  const nodeAt = (id: string) => nodes.get(id) as TreeNode<Native>;

  const freeId = (base: string) => {
    if (!nodes.has(base)) return base;
    let n = 1;
    while (nodes.has(`${base}:${n}`)) n++;
    return `${base}:${n}`;
  };

  const add = (node: TreeNode<Native>) => {
    nodes.set(node.id, node);
    children.set(node.parentId, [...(children.get(node.parentId) ?? []), node.id]);
    chosen.set(node.parentId, node.id);
  };

  const rename = (from: string, to: string) => {
    const node = nodeAt(from);
    nodes.delete(from);
    nodes.set(to, { ...node, id: to });
    children.set(
      node.parentId,
      (children.get(node.parentId) as string[]).map((id) => (id === from ? to : id)),
    );
    const below = children.get(from);
    if (below) {
      children.delete(from);
      children.set(to, below);
      for (const id of below) nodes.set(id, { ...nodeAt(id), parentId: to });
    }
    const pick = chosen.get(from);
    if (pick !== undefined) {
      chosen.delete(from);
      chosen.set(to, pick);
    }
  };

  const refresh = () => {
    const path: TreeNode<Native>[] = [];
    for (let id = head; id !== null; ) {
      const node = nodeAt(id);
      path.unshift(node);
      id = node.parentId;
    }
    const branches: Record<string, TreeBranch> = {};
    for (const node of path) {
      const siblings = children.get(node.parentId) as string[];
      if (siblings.length < 2) continue;
      const index = siblings.indexOf(node.id);
      const previous = snapshot.branches[node.message.id];
      branches[node.message.id] =
        previous?.index === index && previous.count === siblings.length
          ? previous
          : { index, count: siblings.length };
    }
    const samePath =
      path.length === snapshot.path.length && path.every((node, index) => node === snapshot.path[index]);
    const branchKeys = Object.keys(branches);
    const sameBranches =
      branchKeys.length === Object.keys(snapshot.branches).length &&
      branchKeys.every((key) => branches[key] === snapshot.branches[key]);
    if (samePath && sameBranches && head === snapshot.head) return snapshot;
    snapshot = {
      head,
      path: samePath ? snapshot.path : path,
      branches: sameBranches ? snapshot.branches : branches,
    };
    return snapshot;
  };

  const onPath = (messageId: string) => {
    const index = snapshot.path.findIndex((node) => node.message.id === messageId);
    return index === -1 ? undefined : { node: snapshot.path[index] as TreeNode<Native>, index };
  };

  const natives = (end: number) => snapshot.path.slice(0, end).map((node) => node.native);

  const plan = (messageId: string, role: Message["role"]): TreePlan<Native> | undefined => {
    const found = onPath(messageId);
    if (found?.node.message.role !== role) return undefined;
    return { parentId: found.node.parentId, history: natives(found.index) };
  };

  return {
    get: () => snapshot,
    node: (id) => nodes.get(id),

    reconcile(messages, options = {}) {
      let parentId: string | null = null;
      for (const { native, message } of messages) {
        const siblings = children.get(parentId) ?? [];
        const pick = chosen.get(parentId);
        const matches = siblings.filter((id) => nodeAt(id).message.id === message.id);
        const sameVersion =
          message.role === "user" ? matches.find((id) => sameParts(nodeAt(id).message, message)) : undefined;
        const matchId = sameVersion ?? matches.find((id) => id === pick) ?? matches.at(-1);
        let id: string;
        if (matchId === undefined) {
          id = freeId(message.id);
          add({ id, parentId, native, message });
        } else {
          id = matchId;
          const match = nodeAt(id);
          if (match.message !== message || match.native !== native) {
            const keepsOld =
              message.role === "user" && !options.live?.has(message.id) && !sameParts(match.message, message);
            if (keepsOld) {
              rename(id, freeId(message.id));
              add({ id, parentId, native, message });
            } else {
              nodes.set(id, { ...match, native, message });
            }
          }
          chosen.set(parentId, id);
        }
        parentId = id;
      }
      head = parentId;
      return refresh();
    },

    planEdit: (messageId) => plan(messageId, "user"),
    planRegenerate: (messageId) => plan(messageId, "assistant"),

    switchBranch(messageId, index) {
      const found = onPath(messageId);
      if (!found) return undefined;
      const target = children.get(found.node.parentId)?.[index];
      if (target === undefined) return undefined;
      chosen.set(found.node.parentId, target);
      let leaf = target;
      for (let next = chosen.get(leaf); next !== undefined; next = chosen.get(leaf)) leaf = next;
      head = leaf;
      return refresh().path.map((node) => node.native);
    },

    rewind(messageId) {
      const found = onPath(messageId);
      if (found?.node.message.role !== "user") return undefined;
      const { parts } = found.node.message;
      const text = parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n");
      const attachments: UploadedAttachment[] = parts.flatMap((part) =>
        part.type === "file" ? [{ url: part.url, mediaType: part.mediaType, name: part.name }] : [],
      );
      const history = natives(found.index);
      head = found.node.parentId;
      refresh();
      return { history, draft: attachments.length > 0 ? { text, attachments } : { text } };
    },

    export() {
      const stored: StoredTree<Native>["nodes"] = [];
      const visit = (parentId: string | null) => {
        for (const id of children.get(parentId) ?? []) {
          const node = nodeAt(id);
          stored.push({ id, parentId, native: node.native });
          visit(id);
        }
      };
      visit(null);
      return { head, nodes: stored };
    },

    import(tree, toMessage) {
      const saved = { nodes, children, chosen, head };
      nodes = new Map();
      children = new Map();
      chosen = new Map();
      try {
        for (const { id, parentId, native } of tree.nodes) {
          if (nodes.has(id)) throw new Error(`Message tree: "${id}" appears twice.`);
          if (parentId !== null && !nodes.has(parentId)) {
            throw new Error(`Message tree: "${id}" comes before its parent "${parentId}".`);
          }
          add({ id, parentId, native, message: toMessage(native) });
        }
        if (tree.head !== null && !nodes.has(tree.head)) {
          throw new Error(`Message tree: head "${tree.head}" isn't in the tree.`);
        }
      } catch (error) {
        ({ nodes, children, chosen, head } = saved);
        throw error;
      }
      for (let id = tree.head; id !== null; ) {
        const { parentId } = nodeAt(id);
        chosen.set(parentId, id);
        id = parentId;
      }
      head = tree.head;
      refresh();
    },
  };
}
