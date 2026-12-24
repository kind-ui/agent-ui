import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";

import { compileCompletion } from "../../../../eval/genui/compile.mjs";

const block = (body) => `<a2ui>\n${body}\n</a2ui>`;

test("the eval file has six tasks in each scan-or-act category and twelve restraint tasks", () => {
  const samples = parse(
    readFileSync(new URL("../../../../eval/genui/samples.yaml", import.meta.url), "utf8"),
  );
  assert.equal(samples.length, 48);
  assert.equal(new Set(samples.map(({ name }) => name)).size, 48);
  assert.equal(new Set(samples.map(({ messages }) => messages.at(-1).content)).size, 48);
  const counts = new Map();
  for (const { name, tags, assertions, catalogs } of samples) {
    const [category] = tags;
    assert.equal(tags.length, 1, name);
    assert.equal(assertions.expect_no_ui === true, category === "read-once", name);
    assert.deepEqual(
      catalogs.map(({ path }) => path),
      [
        "packages/agent-ui/tests/fixtures/a2ui/catalogs/basic/v1/catalog.json",
        "packages/agent-ui/src/core/genui/kind-catalog.v1.json",
      ],
      name,
    );
    if (category !== "read-once") {
      assert.ok(assertions.required_data_values?.length, name);
      if (category === "facts-summary") assert.ok(!assertions.required_components?.includes("Facts"), name);
      if (category === "tabular-results") assert.ok(assertions.required_components?.includes("Table"), name);
      if (category === "form") assert.equal(assertions.requires_action, true, name);
    }
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  assert.deepEqual(Object.fromEntries(counts), {
    comparison: 6,
    "step-guide": 6,
    "plan-with-figures": 6,
    "facts-summary": 6,
    "tabular-results": 6,
    form: 6,
    "read-once": 12,
  });
});

test("the offline stage returns each surface's final messages once for deterministic assertions", async () => {
  const table = block(
    'surface("places")\nroot = Table(_, [{key: "name", label: "Place"}], [{name: "Cedar Hall"}])',
  );
  const facts = block('surface("details")\nroot = Facts([{label: "Capacity", value: "40"}])');
  const result = await compileCompletion(`${table}\nSeparately, here is the capacity.\n${facts}`);
  assert.equal(result.error, null);
  assert.equal(result.hasSurface, true);
  assert.deepEqual(result.messages, [
    {
      version: "1.0",
      createSurface: {
        surfaceId: "places",
        components: [
          {
            id: "root",
            component: "Table",
            "@catalogId": "https://kindui.dev/a2ui/v1/catalog.json",
            columns: [{ key: "name", label: "Place" }],
            rows: [{ name: "Cedar Hall" }],
          },
        ],
      },
    },
    {
      version: "1.0",
      createSurface: {
        surfaceId: "details",
        components: [
          {
            id: "root",
            component: "Facts",
            "@catalogId": "https://kindui.dev/a2ui/v1/catalog.json",
            items: [{ label: "Capacity", value: "40" }],
          },
        ],
      },
    },
  ]);
});

test("a rejected block fails the offline stage even when a valid surface also arrives", async () => {
  const valid = block('surface("valid")\nroot = Text("A description")');
  for (const [invalid, reason] of [
    ['surface("bad")\nroot = Text()', /missing required property 'text'/],
    ['surface("bad")\nroot = Column([missing])', /Dangling reference 'missing'/],
  ]) {
    const { error, hasSurface } = await compileCompletion(`${valid}\n${block(invalid)}`);
    assert.match(error, reason);
    assert.equal(hasSurface, true);
  }
});

test("restraint samples accept prose but reject an emitted surface", async () => {
  const options = { expectNoUi: true };
  const prose = "A business day usually excludes weekends and local public holidays.";
  assert.deepEqual(await compileCompletion(prose, options), {
    error: null,
    hasSurface: false,
    messages: [],
  });
  assert.match((await compileCompletion(prose)).error, /No surface/);
  assert.match((await compileCompletion(" \n", options)).error, /Empty completion/);
  const result = await compileCompletion(block('surface("note")\nroot = Text("One definition")'), options);
  assert.match(result.error, /Expected no UI/);
  assert.equal(result.hasSurface, true);
});

test("a restraint sample distinguishes an unsupported UI block from plain prose and a rendered surface", async () => {
  const result = await compileCompletion("<a2ui-json>\n{}\n</a2ui-json>", { expectNoUi: true });
  assert.match(result.error, /Expected no UI/);
  assert.equal(result.hasSurface, false);
});

test("an unfinished block is invalid even if it started a surface", async () => {
  const result = await compileCompletion('<a2ui>\nsurface("partial")\nroot = Text("A description")');
  assert.match(result.error, /ended inside an <a2ui> block/);
  assert.equal(result.hasSurface, true);
  assert.deepEqual(result.messages, []);
});
