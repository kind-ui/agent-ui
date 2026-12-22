// Writes `src/core/genui/basic-catalog.ts`, A2UI's basic catalog compiled, and `kind-catalog.ts`, the Kind catalog
// compiled, so the entries ship the specs and not the catalog documents or their compiler. Reads the built dist, so run it after `npm run build`;
// `tests/core/genui-basic-catalog.test.mjs` and `genui-kind-surface.test.mjs` fail when a file differs from what this
// writes.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const pkg = new URL("../packages/agent-ui/", import.meta.url);
export const catalogDocument = new URL("tests/fixtures/a2ui/catalogs/basic/v1/catalog.json", pkg);
const file = fileURLToPath(new URL("src/core/genui/basic-catalog.ts", pkg));

const { compileCatalog } = await import(new URL("dist/core/genui/catalog.js", pkg).href);
const spec = compileCatalog(JSON.parse(readFileSync(catalogDocument, "utf8")));

writeFileSync(
  file,
  `// Written by scripts/build-genui-basic.mjs from A2UI's basic catalog (catalogs/basic/v1/catalog.json); don't edit.
import type { CatalogSpec } from "./catalog.js";

export const basicCatalog: CatalogSpec = ${JSON.stringify(spec)};
`,
);
execFileSync("npx", ["biome", "format", "--write", file], { stdio: "ignore" });

const kindFile = fileURLToPath(new URL("src/core/genui/kind-catalog.ts", pkg));
const kind = compileCatalog(
  JSON.parse(readFileSync(new URL("src/core/genui/kind-catalog.v1.json", pkg), "utf8")),
);
writeFileSync(
  kindFile,
  `// Written by scripts/build-genui-basic.mjs from the Kind catalog (kind-catalog.v1.json); don't edit.
import type { CatalogSpec } from "./catalog.js";

export const kindCatalog: CatalogSpec = ${JSON.stringify(kind)};
`,
);
execFileSync("npx", ["biome", "format", "--write", kindFile], { stdio: "ignore" });
