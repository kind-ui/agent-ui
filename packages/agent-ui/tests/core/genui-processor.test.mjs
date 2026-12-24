import assert from "node:assert/strict";
import { test } from "node:test";
import { basicCatalog, Processor, preloadChecks } from "@kind-ui/agent-ui/experimental/genui";
import { compileCatalog } from "../../dist/core/genui/catalog.js";

await preloadChecks();

const create = (components, extra = {}) => ({
  version: "1.0",
  createSurface: { surfaceId: "s", catalogId: basicCatalog.id, components, ...extra },
});
const text = (id, value) => ({ id, component: "Text", text: value });
const quiet = (options = {}) => {
  const errors = [];
  const processor = new Processor({
    catalogs: [basicCatalog],
    onError: (m) => errors.push(m.error),
    ...options,
  });
  return { processor, errors };
};

test("a deleted surface stays deleted when a queued flush runs", async () => {
  const { processor } = quiet();
  processor.process(create([text("root", { "@path": "/a" })]));
  const surface = processor.surfaces.get("s");
  let roots = 0;
  surface.onRoot(() => roots++);
  processor.process([
    { version: "1.0", updateDataModel: { surfaceId: "s", path: "/a", value: "x" } },
    { version: "1.0", deleteSurface: { surfaceId: "s" } },
  ]);
  await new Promise((resolve) => setTimeout(resolve));
  assert.equal(surface.root, undefined);
  assert.equal(roots, 1);
});

test("a createSurface whose data the model refuses leaves no surface, and a retry works", () => {
  const { processor } = quiet();
  assert.throws(() =>
    processor.process(create([text("root", "hi")], { dataModel: { a: 1, constructor: 2 } })),
  );
  assert.equal(processor.surfaces.has("s"), false);
  processor.process(create([text("root", "hi")], { dataModel: { a: 1 } }));
  assert.equal(processor.surfaces.get("s").root.props.text.value, "hi");
});

test("Object.prototype names are neither functions nor component types", () => {
  assert.throws(
    () =>
      quiet({ validation: {} }).processor.process(
        create([text("root", { "@call": "constructor", args: { x: { "@path": "/secret" } } })]),
      ),
    /Unrecognized function 'constructor'/,
  );
  const { processor } = quiet();
  processor.process(create([{ id: "root", component: "toString" }]));
  assert.equal(processor.surfaces.get("s").root.state, "unknown-type");
});

test("a surface mounts at most 10,000 nodes without a validation config", () => {
  const { processor, errors } = quiet();
  const children = Array.from({ length: 40 }, () => "b");
  processor.process(
    create([
      { id: "root", component: "Column", children },
      { id: "b", component: "Column", children: Array.from({ length: 40 }, () => "c") },
      { id: "c", component: "Column", children: Array.from({ length: 40 }, () => "d") },
      text("d", "leaf"),
    ]),
  );
  let count = 0;
  const walk = (node) => {
    count++;
    for (const child of node.childNodes) walk(child);
  };
  walk(processor.surfaces.get("s").root);
  assert.ok(count <= 10_000, `${count} nodes`);
  assert.deepEqual(
    errors.map((error) => error.code),
    ["RECURSION_LIMIT_EXCEEDED"],
  );
});

test("a large flat data update is accepted", () => {
  const { processor } = quiet();
  processor.process(create([text("root", "hi")]));
  processor.process({
    version: "1.0",
    updateDataModel: { surfaceId: "s", path: "/rows", value: Array(200_000).fill(1) },
  });
  assert.equal(processor.surfaces.get("s").data.get("/rows").length, 200_000);
});

test("a catalog without a protocolVersion is v0.9", () => {
  assert.equal(compileCatalog({ catalogId: "old", components: {} }).version, "0.9");
});

test("a URL marked inside a structure is checked when it arrives as a string or an undeclared key", () => {
  const url = { type: "string", "x-a2ui-url-context": "media" };
  const catalog = compileCatalog({
    catalogId: "c",
    protocolVersion: "1.0",
    components: {
      Pic: {
        type: "object",
        properties: {
          component: { const: "Pic" },
          source: { oneOf: [url, { type: "object", properties: { src: url } }] },
          links: {
            type: "object",
            properties: { label: { type: "string" } },
            additionalProperties: { type: "string", "x-a2ui-url-context": "navigation" },
          },
        },
      },
    },
  });
  const processor = new Processor({ catalogs: [catalog] });
  processor.process({
    version: "1.0",
    createSurface: {
      surfaceId: "s",
      catalogId: "c",
      components: [
        {
          id: "root",
          component: "Pic",
          source: "javascript:alert(1)",
          links: { label: "x", evil: "javascript:alert(2)" },
        },
      ],
    },
  });
  const { props } = processor.surfaces.get("s").root;
  assert.equal(props.source, null);
  assert.equal(props.links.evil, null);
});
