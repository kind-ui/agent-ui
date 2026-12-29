type FoldedCall<Call, Item> = Call extends object
  ? Omit<Call, "approval"> & { approval?: Item | ("approval" extends keyof Call ? Call["approval"] : never) }
  : never;

type ApprovalKeys<Item, Key> = {
  callKey: (item: Item) => Key | undefined;
  approvalKey: (item: Item) => Key | undefined;
};

/** Keeps calls in order and attaches the last approval record with a matching key, pending or settled. */
export function foldApprovals<Item extends object, Key>(
  items: readonly Item[],
  keys: ApprovalKeys<Item, Key>,
): FoldedCall<Item, Item>[];
export function foldApprovals<Item extends object, Key>(
  items: readonly Item[],
  keys: ApprovalKeys<Item, Key>,
): object[] {
  const approvals = new Map<Key, Item>();
  for (const item of items) {
    const key = keys.approvalKey(item);
    if (key !== undefined) approvals.set(key, item);
  }
  const calls: (Item | (Omit<Item, "approval"> & { approval: Item }))[] = [];
  for (const item of items) {
    const key = keys.callKey(item);
    if (key === undefined) continue;
    const approval = approvals.get(key);
    calls.push(approval ? { ...item, approval } : item);
  }
  return calls;
}
