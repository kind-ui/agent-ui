import { Diff } from "@/components/ui/solid/diff";

const before = `export async function save(draft: Draft) {
  const saved = await db.drafts.update(draft);
  await search.index(saved);
  return saved;
}
`;

const after = `export async function save(draft: Draft) {
  if (await changed(draft)) {
    const saved = await db.drafts.update(draft);
    await search.index(saved);
    return saved;
  }
  return draft;
}
`;

export default function DiffSplitExample() {
  return (
    <Diff
      class="w-full"
      files={[{ path: "src/drafts/save.ts", before, after }]}
      defaultView={{ layout: "split", ignoreWhitespace: true }}
    />
  );
}
