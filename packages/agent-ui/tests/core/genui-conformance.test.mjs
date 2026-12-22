import assert from "node:assert/strict";
import { after, test } from "node:test";
import { preloadChecks } from "../../dist/core/genui/processor.js";
import { handlers } from "./genui/handlers.mjs";
import { runSuite } from "./genui/harness.mjs";
import { skipper, unused } from "./genui/skips.mjs";

// The suites expect every check to run as a message arrives; `genui-lazy.test.mjs` covers the first load.
await preloadChecks();

// A2UI v1.0 conformance (design §11): each suite of `conformance/core/` the profile covers, every case run or
// skipped by name with its reason (`genui/skips.mjs`).

const SUITES = [
  "message_processor_v1_0",
  "data_model",
  "data_model_pointers",
  "data_context",
  "data_deletion",
  "node_resolution",
  "functions",
  "expressions",
  "index_function",
  "actions",
  "multi_catalog",
  "composition_constraints",
  "reserved_keys",
  "error_responses",
  "validator_v1_0",
  "accessibility",
  "url_security_policy",
];

const used = new Set();

for (const suite of SUITES) {
  test(`A2UI conformance: ${suite}`, async (t) => {
    const result = await runSuite(suite, handlers, skipper(suite, used));
    t.diagnostic(`${result.passed.length} passed, ${result.skipped.length} skipped`);
    const failures = result.failed.map(({ name, error }) => `${name}: ${error?.message ?? error}`);
    assert.deepEqual(failures, [], `${suite} failures`);
  });
}

after(() => {
  assert.deepEqual(unused(used), [], "skips that match no case");
});
