// Writes `src/adapters/ai-sdk/genui/catalogs.ts`: the catalog documents the server prompts with and checks against,
// A2UI's basic catalog and the Kind catalog, as modules, so the server entry reads no files and bundles as is.
// `tests/core/genui-server.test.mjs` fails when the file differs from the documents.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const pkg = new URL("../packages/agent-ui/", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, pkg), "utf8"));
const file = fileURLToPath(new URL("src/adapters/ai-sdk/genui/catalogs.ts", pkg));

writeFileSync(
  file,
  `// biome-ignore-all lint/suspicious/noThenProperty: JSON Schema's \`if\`/\`then\`, as the documents have it.
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the documents describe A2UI's \`\${…}\` expressions.
// Written by scripts/build-genui-server.mjs from A2UI's basic catalog (catalogs/basic/v1/catalog.json) and
// src/core/genui/kind-catalog.v1.json; don't edit.

export const basicCatalogDocument: Record<string, unknown> = ${JSON.stringify(read("tests/fixtures/a2ui/catalogs/basic/v1/catalog.json"))};

export const kindCatalogDocument: Record<string, unknown> = ${JSON.stringify(read("src/core/genui/kind-catalog.v1.json"))};
`,
);
execFileSync("npx", ["biome", "format", "--write", file], { stdio: "ignore" });
