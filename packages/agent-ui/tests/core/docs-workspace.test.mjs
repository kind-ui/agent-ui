import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createProcessor } from "@mdx-js/mdx";
import { createStringifier } from "fumadocs-core/mdx-plugins/stringifier";
import { VFile } from "vfile";
import { loadConfigFromFile } from "vite";

test("ExampleCode uses the MDX workspace directory for Markdown output", async (t) => {
  const workspace = await mkdtemp(join(tmpdir(), "kind-docs-workspace-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  await mkdir(join(workspace, "examples"));
  await writeFile(join(workspace, "examples", "workspace-example.tsx"), "export const example = 42;\n");

  const configPath = fileURLToPath(new URL("../../../../apps/docs/source.config.ts", import.meta.url));
  const { config } = await loadConfigFromFile(
    { command: "build", mode: "production" },
    configPath,
    undefined,
    "silent",
  );
  const processor = createProcessor(config.mdxOptions);
  const file = new VFile({ cwd: workspace, value: '<ExampleCode example="workspace-example" />' });
  const tree = processor.parse(file);
  await processor.run(tree, file);

  assert.equal(
    createStringifier(file, "markdown").stringify(tree),
    '```tsx tab="React"\nexport const example = 42;\n```',
  );
});
