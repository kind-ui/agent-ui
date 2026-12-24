import assert from "node:assert/strict";
import { test } from "node:test";
import { basicCatalog, Processor, preloadChecks } from "@kind-ui/agent-ui/experimental/genui";

// The checks that load on first use, before anything has loaded them. The tests run in order, since a load stays
// for the rest of the process: the graph checks load in the second, the regex dialect in the third.

const field = (pattern) => ({
  id: "root",
  component: "TextField",
  label: "Code",
  value: { "@path": "/code" },
  "@checks": [
    {
      condition: { "@call": "regex", args: { value: { "@path": "/code" }, pattern } },
      message: "Use three digits",
    },
  ],
});
const create = (surfaceId, components, extra = {}) => ({
  version: "1.0",
  createSurface: { surfaceId, catalogId: basicCatalog.id, components, ...extra },
});
const props = (processor, id) => processor.surfaces.get(id).root.props;

test("without a ValidationConfig, the basic catalog applies messages as they arrive", () => {
  const processor = new Processor({ catalogs: [basicCatalog] });
  processor.process(create("s", [{ id: "root", component: "Text", text: "hi" }]));
  assert.equal(props(processor, "s").text.value, "hi");
});

test("messages that need the graph checks wait for them in order, and a failed one stops nothing after it", async () => {
  const errors = [];
  const processor = new Processor({
    catalogs: [basicCatalog],
    validation: {},
    onError: (message) => errors.push(message.error.code),
  });
  processor.process(create("s", [{ id: "root", component: "Text", text: { "@path": "/a" } }]));
  processor.process({ version: "1.0", updateDataModel: { surfaceId: "s", path: "/a", value: "one" } });
  processor.process({
    version: "1.0",
    updateComponents: {
      surfaceId: "s",
      components: [{ id: "root", component: "Column", children: ["gone"] }],
    },
  });
  processor.process({ version: "1.0", updateDataModel: { surfaceId: "s", path: "/a", value: "two" } });
  assert.equal(processor.surfaces.size, 0);
  await processor.ready;
  assert.equal(props(processor, "s").text.value, "two");
  assert.deepEqual(errors, ["INTEGRITY_ERROR"]);
  assert.throws(
    () =>
      processor.process({
        version: "1.0",
        updateComponents: {
          surfaceId: "s",
          components: [{ id: "root", component: "Column", children: ["gone"] }],
        },
      }),
    /Dangling reference/,
  );
});

test("regex on the first message: checks wait without an error, wrapped ones too, and actions run once it loads", async () => {
  const actions = [];
  const processor = new Processor({
    catalogs: [basicCatalog],
    onAction: (message) => actions.push(message.action),
  });
  const pattern = "^[0-9]{3}$";
  const matches = { "@call": "regex", args: { value: { "@path": "/code" }, pattern } };
  processor.process([
    create("pass", [field(pattern)], { dataModel: { code: "123" } }),
    create("fail", [field(pattern)], { dataModel: { code: "12a" } }),
    create(
      "negated",
      [{ ...field(pattern), "@checks": [{ condition: { "@call": "not", args: { value: matches } } }] }],
      {
        dataModel: { code: "12a" },
      },
    ),
    create(
      "button",
      [
        {
          id: "root",
          component: "Button",
          child: "label",
          action: { event: { name: "send", context: { ok: matches } } },
        },
        { id: "label", component: "Text", text: "Send" },
      ],
      { dataModel: { code: "123" } },
    ),
  ]);
  for (const id of ["pass", "fail", "negated"]) {
    assert.equal(props(processor, id).isValid, false);
    assert.deepEqual(props(processor, id).validationErrors, []);
  }
  props(processor, "button").action();
  assert.deepEqual(actions, []);
  await preloadChecks();
  for (const id of ["pass", "fail", "negated"]) processor.surfaces.get(id).flush();
  assert.equal(props(processor, "pass").isValid, true);
  assert.deepEqual(props(processor, "fail").validationErrors, ["Use three digits"]);
  assert.equal(props(processor, "negated").isValid, true);
  assert.deepEqual(
    actions.map((action) => action.context),
    [{ ok: { valid: true } }],
  );
});
