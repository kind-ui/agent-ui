import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { Catalog, validatePayload } from "@a2ui/agent";

// The server validates every surface the model writes with `@a2ui/agent`, so a bump of the pinned pair
// (`@a2ui/agent` 0.4.0, `@a2ui/web_core` 0.18.0) must still accept A2UI's own basic catalog examples.
const basic = new URL("../fixtures/a2ui/catalogs/basic/v1/", import.meta.url);
const catalog = Catalog.fromJson(JSON.parse(readFileSync(new URL("catalog.json", basic), "utf8")));
const examples = readdirSync(new URL("examples/", basic)).sort();

// Examples the pinned validator rejects, with why. A fix upstream fails the test, so the entry is removed.
const EXCEPTIONS = {
  // Its loading placeholders are swapped in later, so they aren't reachable from `root` yet.
  "incremental-dashboard.json": /Component 'panel_a_loading' is not reachable from 'root'/,
};

test("A2UI's 43 basic catalog examples", () => assert.equal(examples.length, 43));

for (const name of examples) {
  test(`the server validator ${EXCEPTIONS[name] ? "rejects" : "accepts"} ${name}`, () => {
    const { messages } = JSON.parse(readFileSync(new URL(`examples/${name}`, basic), "utf8"));
    const validate = () => validatePayload([catalog], messages);
    if (EXCEPTIONS[name]) assert.throws(validate, EXCEPTIONS[name]);
    else validate();
  });
}
