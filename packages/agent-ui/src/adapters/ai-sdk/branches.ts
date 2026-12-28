// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { UIMessage } from "ai";

/** Where a message sits among its versions: Message's `branchIndex` and `branchCount`. */
export interface Branch {
  index: number;
  count: number;
  /** The first version's id, the same for every version, so a row keyed by it stays as its versions change. */
  key: string;
}

/** The versions shown now. Each keeps its object while the path and its branches don't change. */
export interface BranchesState<UI extends UIMessage = UIMessage> {
  /** The messages on the path, from the first: what the chat shows. */
  messages: readonly UI[];
  /** Where each path message with other versions sits, by message id. */
  branches: Readonly<Record<string, Branch>>;
}

/** Every version, for saving beside the chat's messages. Nodes come after their parents. */
export interface StoredBranches<UI extends UIMessage = UIMessage> {
  /** The last message shown, `null` for none. */
  head: string | null;
  /** `id` is unique among the nodes; `message.id` is the chat's, which an earlier version of it shares. */
  nodes: { id: string; parentId: string | null; message: UI }[];
}

/** Every version of a chat's messages, as a tree. It never calls the chat; `createChatView` does, with `branches`. */
export interface ChatBranches<UI extends UIMessage = UIMessage> {
  get(): BranchesState<UI>;
  /**
   * Takes the chat's messages as the path shown. Equal ids update in place, and the rest after the first id that
   * differs becomes a sibling of the versions before. A user message changed under its id keeps its old version too,
   * since `sendMessage({ messageId })` edits in place.
   */
  record(messages: readonly UI[]): BranchesState<UI>;
  /**
   * Shows the `index`th version of a path message, and below it the versions last shown, and returns the messages to
   * hand the chat. `undefined` without that message or version.
   */
  select(messageId: string, index: number): UI[] | undefined;
  /** Every version, to save. */
  snapshot(): StoredBranches<UI>;
  /** Replaces every version. Throws, keeping them, when a node comes before its parent or `head` is missing. */
  restore(stored: StoredBranches<UI>): void;
}

type TreeNode<UI> = { id: string; parentId: string | null; message: UI };

const sameParts = (a: UIMessage, b: UIMessage) =>
  a === b || JSON.stringify(a.parts) === JSON.stringify(b.parts);

/**
 * Every version of a chat's messages, which edit and regenerate keep as branches. Pass it to `ChatConversation`'s
 * `branches`, or `true` there for one per chat. Pass `snapshot()` back to keep the versions across reloads.
 */
export function createChatBranches<UI extends UIMessage = UIMessage>(
  stored?: StoredBranches<UI>,
): ChatBranches<UI> {
  let nodes = new Map<string, TreeNode<UI>>();
  let children = new Map<string | null, string[]>();
  let chosen = new Map<string | null, string>();
  let head: string | null = null;
  let path: TreeNode<UI>[] = [];
  let state: BranchesState<UI> = { messages: [], branches: {} };

  // Every id and parent read here comes from the tree's own lists, so its node and siblings exist.
  const nodeAt = (id: string) => nodes.get(id) as TreeNode<UI>;

  const freeId = (base: string) => {
    if (!nodes.has(base)) return base;
    let n = 1;
    while (nodes.has(`${base}:${n}`)) n++;
    return `${base}:${n}`;
  };

  const add = (node: TreeNode<UI>) => {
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
    const next: TreeNode<UI>[] = [];
    for (let id = head; id !== null; ) {
      const node = nodeAt(id);
      next.unshift(node);
      id = node.parentId;
    }
    const branches: Record<string, Branch> = {};
    for (const node of next) {
      const siblings = children.get(node.parentId) as string[];
      if (siblings.length < 2) continue;
      const index = siblings.indexOf(node.id);
      const previous = state.branches[node.message.id];
      const key = nodeAt(siblings[0] as string).message.id;
      branches[node.message.id] =
        previous?.index === index && previous.count === siblings.length && previous.key === key
          ? previous
          : { index, count: siblings.length, key };
    }
    const samePath = next.length === path.length && next.every((node, index) => node === path[index]);
    const keys = Object.keys(branches);
    const sameBranches =
      keys.length === Object.keys(state.branches).length &&
      keys.every((key) => branches[key] === state.branches[key]);
    if (samePath && sameBranches) return state;
    if (!samePath) path = next;
    state = {
      messages: samePath ? state.messages : next.map((node) => node.message),
      branches: sameBranches ? state.branches : branches,
    };
    return state;
  };

  const restore = (tree: StoredBranches<UI>) => {
    const saved = { nodes, children, chosen };
    nodes = new Map();
    children = new Map();
    chosen = new Map();
    try {
      for (const { id, parentId, message } of tree.nodes) {
        if (nodes.has(id)) throw new Error(`Chat branches: "${id}" appears twice.`);
        if (parentId !== null && !nodes.has(parentId)) {
          throw new Error(`Chat branches: "${id}" comes before its parent "${parentId}".`);
        }
        add({ id, parentId, message });
      }
      if (tree.head !== null && !nodes.has(tree.head)) {
        throw new Error(`Chat branches: head "${tree.head}" isn't a node.`);
      }
    } catch (error) {
      ({ nodes, children, chosen } = saved);
      throw error;
    }
    for (let id = tree.head; id !== null; ) {
      const { parentId } = nodeAt(id);
      chosen.set(parentId, id);
      id = parentId;
    }
    head = tree.head;
    refresh();
  };

  // The node `message` takes under `parentId`: the version shown, one with its id, or a new one.
  const place = (parentId: string | null, message: UI): string => {
    const pick = chosen.get(parentId);
    // The version shown, unchanged: the usual case on every chunk.
    if (pick !== undefined && nodeAt(pick).message === message) return pick;
    const matches = (children.get(parentId) ?? []).filter((id) => nodeAt(id).message.id === message.id);
    const sameVersion =
      message.role === "user" ? matches.find((id) => sameParts(nodeAt(id).message, message)) : undefined;
    const id = sameVersion ?? matches.find((each) => each === pick) ?? matches.at(-1);
    if (id === undefined) {
      const added = freeId(message.id);
      add({ id: added, parentId, message });
      return added;
    }
    const match = nodeAt(id);
    if (match.message === message) return id;
    if (message.role === "user" && !sameParts(match.message, message)) {
      rename(id, freeId(message.id));
      add({ id, parentId, message });
    } else nodes.set(id, { ...match, message });
    return id;
  };

  if (stored) restore(stored);

  return {
    get: () => state,

    record(messages) {
      let parentId: string | null = null;
      for (const message of messages) {
        const id = place(parentId, message);
        chosen.set(parentId, id);
        parentId = id;
      }
      head = parentId;
      return refresh();
    },

    select(messageId, index) {
      const node = path.find((each) => each.message.id === messageId);
      if (!node) return undefined;
      const target = children.get(node.parentId)?.[index];
      if (target === undefined) return undefined;
      chosen.set(node.parentId, target);
      let leaf = target;
      for (let next = chosen.get(leaf); next !== undefined; next = chosen.get(leaf)) leaf = next;
      head = leaf;
      return [...refresh().messages];
    },

    snapshot() {
      const stored: StoredBranches<UI>["nodes"] = [];
      const pending = [...(children.get(null) ?? [])].reverse();
      for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
        const { parentId, message } = nodeAt(id);
        stored.push({ id, parentId, message });
        for (const child of [...(children.get(id) ?? [])].reverse()) pending.push(child);
      }
      return { head, nodes: stored };
    },

    restore,
  };
}

const perChat = new WeakMap<object, ChatBranches<never>>();

/**
 * `ChatConversation`'s `branches` for one chat: yours, or with `true` one made for the chat, known by its
 * `sendMessage`, which every binding keeps for the chat's life.
 */
export function branchesOf<UI extends UIMessage>(
  chat: { sendMessage: object },
  branches: boolean | ChatBranches<UI> | undefined,
): ChatBranches<UI> | undefined {
  if (branches !== true) return branches || undefined;
  let made = perChat.get(chat.sendMessage) as ChatBranches<UI> | undefined;
  if (!made) {
    made = createChatBranches<UI>();
    perChat.set(chat.sendMessage, made as ChatBranches<never>);
  }
  return made;
}
