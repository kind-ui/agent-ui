import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { basicCatalog } from "@kind-ui/agent-ui/experimental/genui";
import { compileCatalog } from "../../dist/core/genui/catalog.js";

test("the shipped basic catalog is the one build-genui-basic.mjs compiles", () => {
  const document = JSON.parse(
    readFileSync(new URL("../fixtures/a2ui/catalogs/basic/v1/catalog.json", import.meta.url), "utf8"),
  );
  assert.deepEqual(
    basicCatalog,
    compileCatalog(document),
    "basic-catalog.ts is stale: run npm run build:genui-basic",
  );
});
