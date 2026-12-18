import type { DiffFile } from "@kind-ui/agent-ui";
import { files } from "./diff.js";

/** A run that edited four files in three folders, renamed one and added one, as a review shows it. */
export const review: DiffFile[] = [
  files.signIn,
  files.session,
  files.page,
  files.password,
  files.packageJson,
];

/** `count` small files in a few folders, each with one change, for the budgets. */
export const manyFiles = (count: number): DiffFile[] =>
  Array.from({ length: count }, (_, i) => ({
    path: `src/part-${i % 5}/file-${String(i).padStart(2, "0")}.ts`,
    patch: `--- a/file.ts\n+++ b/file.ts\n@@ -1,3 +1,3 @@\n const a = ${i};\n-const b = 1;\n+const b = 2;\n const c = 3;\n`,
  }));

/** Every selection change the host heard, as "path reason". */
export type ChangeReviewLog = { selected: string[] };
