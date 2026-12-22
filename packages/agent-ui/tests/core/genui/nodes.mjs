import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { compileCatalog } from "../../../dist/core/genui/catalog.js";
import { basicFunctions } from "../../../dist/core/genui/functions.js";
import { Binding, Node } from "../../../dist/core/genui/nodes.js";
import { Processor, Surface } from "../../../dist/core/genui/processor.js";
import { assertKnownKeys, clone, conformancePath, deepEqual, keys, readJson } from "./harness.mjs";

// `resolve_nodes` (`conformance/core/node_resolution.md`): builds a surface from a fixture, then checks the tree of
// nodes, by position, after each operation, with the props, emissions, identities and disposals it names.

const STEP_KEYS = keys(
  "op",
  "path",
  "value",
  "components",
  "component_id",
  "node",
  "property",
  "metadata",
  "messages",
  "expect",
);
const EXPECT_KEYS = keys(
  "nodes",
  "emissions",
  "created_emissions",
  "metadata_emissions",
  "same_nodes",
  "replaced_nodes",
  "destroyed",
  "data",
  "events",
  "functions",
  "errors",
);
const NODE_KEYS = keys(
  "component_id",
  "type",
  "state",
  "data_path",
  "props",
  "metadata",
  "isValid",
  "validationErrors",
  "validationResults",
);

/** Every mounted node by position: `root`, then each child under its property, `root/children/0`. */
function positions(root) {
  const found = new Map();
  const walk = (node, at) => {
    found.set(at, node);
    const visit = (value, path) => {
      if (value instanceof Node) walk(value, path);
      else if (Array.isArray(value)) for (const [i, each] of value.entries()) visit(each, `${path}/${i}`);
      else if (value && typeof value === "object" && !(value instanceof Binding))
        for (const [key, each] of Object.entries(value)) visit(each, `${path}/${key}`);
    };
    if (node.state === "resolved")
      for (const [key, value] of Object.entries(node.props)) visit(value, `${at}/${key}`);
  };
  if (root) walk(root, "root");
  return found;
}

// A prop as the suite writes it: a binding as `{value, writable}`, a child as `{node}`, an action as `{action}`.
function shown(value, addressOf) {
  if (value instanceof Binding) return { value: value.value ?? null, writable: value.set !== undefined };
  if (value instanceof Node) return { node: addressOf(value) };
  if (typeof value === "function") return { action: true };
  if (Array.isArray(value)) return value.map((each) => shown(each, addressOf));
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, shown(each, addressOf)]));
  return value;
}

export function resolveNodes(testCase) {
  // Every node is watched from its creation, on every surface, so emissions after creation count.
  const track = Surface.prototype.track;
  const listeners = [];
  Surface.prototype.track = function (node, mounted) {
    if (mounted) for (const listener of listeners) listener(node);
    return track.call(this, node, mounted);
  };
  try {
    return run(testCase, (listener) => listeners.push(listener));
  } finally {
    Surface.prototype.track = track;
  }
}

const BASIC_V09 = /catalogs\/basic\/v0_9(_1)?\/catalog\.json$/;
const BASIC_V1 = "../catalogs/basic/v1/catalog.json";

/**
 * A v0.9.1 fixture's syntax in v1.0: `{path}` bindings as `@path`, `{call}` calls as `@call`, `checks` and
 * `accessibility` as `@checks` and `@accessibility`, messages as version 1.0 on the v1 basic catalog. Node
 * resolution itself doesn't depend on the version, so the suite's v0.9.1 cases check the same behavior.
 */
export function lower(value, root = true) {
  if (Array.isArray(value)) return value.map((each) => lower(each, root));
  if (!value || typeof value !== "object") return value;
  const keys = Object.keys(value);
  if (keys.length === 1 && keys[0] === "path") return { "@path": value.path };
  if (typeof value.call === "string") {
    const out = { "@call": value.call };
    if (value.args) out.args = lower(value.args, false);
    return out;
  }
  const out = {};
  for (const [key, each] of Object.entries(value)) {
    if (key === "version") out.version = "1.0";
    else if (key === "theme") continue;
    else if (key === "catalogId" && typeof each === "string" && /v0_9/.test(each))
      out.catalogId = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";
    else if (root && (key === "checks" || key === "accessibility")) out[`@${key}`] = lower(each, false);
    else
      out[key] = lower(
        each,
        key === "components" ||
          key === "createSurface" ||
          key === "updateComponents" ||
          (root && Array.isArray(value)),
      );
  }
  return out;
}

function run(testCase, onCreated) {
  assertKnownKeys(testCase, keys("action", "fixture", "expect", "steps"), "resolve_nodes");
  let fixture = parse(readFileSync(conformancePath(testCase.fixture), "utf8"));
  assertKnownKeys(fixture, keys("catalog", "data", "components", "surface"), "fixture");
  if (BASIC_V09.test(fixture.catalog)) {
    fixture = {
      ...fixture,
      catalog: BASIC_V1,
      components: (fixture.components ?? []).map((each) => lower(each)),
    };
    testCase = {
      ...testCase,
      steps: (testCase.steps ?? []).map((step) => ({
        ...step,
        components: step.components?.map((each) => lower(each)),
        messages: step.messages && lower(step.messages),
      })),
    };
  }
  const document = readJson(conformancePath(fixture.catalog));
  const catalog = compileCatalog({ protocolVersion: "1.0", ...document });
  catalog.version = "1.0";
  // Catalog functions are recorders that return null; `@index` evaluates.
  const calls = [];
  const functions = { "@index": basicFunctions["@index"] };
  for (const name of Object.keys(catalog.functions))
    functions[name] = (args) => {
      calls.push({ name, args: clone(args) });
      return null;
    };
  const events = [];
  const errors = [];
  const processor = new Processor({
    catalogs: [catalog],
    functions,
    onAction: ({ action }) => events.push(action),
    onError: (message) => errors.push(message.error),
  });

  // Every node ever created, watched from its creation: props and metadata emissions, and disposals.
  const watched = new Map();
  const watch = (node) => {
    if (watched.has(node)) return;
    const record = { props: 0, metadata: 0, destroyed: 0, emitted: undefined };
    watched.set(node, record);
    node.subscribe((props) => {
      record.props++;
      record.emitted = props;
    });
    node.onMetadata(() => record.metadata++);
    node.onDestroyed(() => record.destroyed++);
  };
  const created = new Set();
  onCreated((node) => {
    created.add(node);
    watch(node);
  });
  const surfaceId = "s";
  if (fixture.surface !== false) {
    processor.process({ version: "1.0", createSurface: { surfaceId, catalogId: catalog.id } });
    const surface = processor.surfaces.get(surfaceId);
    surface.write("/", clone(fixture.data ?? {}));
    if ((fixture.components ?? []).length > 0)
      processor.process({
        version: "1.0",
        updateComponents: { surfaceId, components: clone(fixture.components) },
      });
  }
  const surface = () => processor.surfaces.get(surfaceId);
  let tree = positions(surface()?.root);
  let disposed = false;

  const check = (expect, before, fresh) => {
    assertKnownKeys(expect, EXPECT_KEYS, "resolve_nodes.expect");
    const now = disposed ? new Map() : positions(surface()?.root);
    const addressOf = (node) => [...now].find(([, each]) => each === node)?.[0];
    assert.deepEqual([...now.keys()].sort(), Object.keys(expect.nodes ?? {}).sort(), "mounted positions");
    assert.equal(new Set(now.values()).size, now.size, "distinct node objects");
    for (const [at, want] of Object.entries(expect.nodes ?? {})) {
      assertKnownKeys(want, NODE_KEYS, `nodes.${at}`);
      const node = now.get(at);
      if (want.component_id !== undefined)
        assert.equal(node.componentId, want.component_id, `${at} component`);
      if (want.type !== undefined) assert.equal(node.type, want.type, `${at} type`);
      if (want.state !== undefined) assert.equal(node.state, want.state, `${at} state`);
      if (want.data_path !== undefined) assert.equal(node.dataPath, want.data_path, `${at} data path`);
      if ("metadata" in want) deepEqual(node.metadata ?? null, want.metadata, `${at} metadata`);
      for (const key of ["isValid", "validationErrors", "validationResults"])
        if (key in want) deepEqual(node.props[key], want[key], `${at}.${key}`);
      for (const [key, value] of Object.entries(want.props ?? {}))
        deepEqual(JSON.parse(JSON.stringify(shown(node.props[key], addressOf))), value, `${at}.${key}`);
    }
    if (!before) return;
    const counts = (field, nodes) =>
      Object.fromEntries(
        [...nodes]
          .map(([at, node]) => [at, watched.get(node)?.[field] ?? 0])
          .filter(([, count]) => count > 0),
      );
    const retained = [...now].filter(([at, node]) => before.get(at) === node);
    deepEqual(counts("props", retained), expect.emissions ?? {}, "emissions");
    for (const [at, node] of retained) {
      const record = watched.get(node);
      if (record?.props > 0) assert.equal(record.emitted, node.props, `${at} last emission is its props`);
    }
    deepEqual(counts("metadata", retained), expect.metadata_emissions ?? {}, "metadata emissions");
    if (expect.created_emissions)
      for (const [at, count] of Object.entries(expect.created_emissions)) {
        assert.ok(fresh.has(now.get(at)), `${at} was created`);
        assert.equal(watched.get(now.get(at))?.props ?? 0, count, `${at} created emissions`);
      }
    for (const at of expect.same_nodes ?? []) assert.equal(now.get(at), before.get(at), `${at} kept`);
    for (const at of expect.replaced_nodes ?? [])
      assert.notEqual(now.get(at), before.get(at), `${at} replaced`);
    const destroyed = {};
    for (const [node, record] of watched)
      if (record.destroyed > 0) {
        assert.ok(node.disposed, "a destroyed node is disposed");
        const at = [...before].find(([, each]) => each === node)?.[0] ?? node.componentId;
        destroyed[at] = record.destroyed;
      }
    deepEqual(destroyed, expect.destroyed ?? {}, "destroyed");
    for (const [path, value] of Object.entries(expect.data ?? {}))
      deepEqual(surface().data.get(path), value, `data ${path}`);
    const want = (expect.events ?? []).map((event) => ({ ...event }));
    const got = events.map((event, i) => {
      const out = { name: event.name, source_component_id: event.sourceComponentId, context: event.context };
      if (want[i] && "metadata" in want[i]) out.metadata = event.metadata;
      return out;
    });
    deepEqual(got, want, "events");
    deepEqual(calls, expect.functions ?? [], "functions");
    if (expect.errors)
      deepEqual(
        errors.map(({ code, surfaceId }) => ({ code, surfaceId })),
        expect.errors,
        "errors",
      );
  };

  check(testCase.expect);
  for (const step of testCase.steps ?? []) {
    assertKnownKeys(step, STEP_KEYS, "resolve_nodes step");
    for (const record of watched.values()) Object.assign(record, { props: 0, metadata: 0, destroyed: 0 });
    events.length = 0;
    calls.length = 0;
    errors.length = 0;
    const known = new Set(watched.keys());
    const current = surface();
    switch (step.op) {
      case "set_data":
        current.write(step.path, clone(step.value));
        break;
      case "update_components":
        processor.process({
          version: "1.0",
          updateComponents: { surfaceId, components: clone(step.components) },
        });
        break;
      case "remove_component":
        current.remove(step.component_id);
        break;
      case "write":
        tree.get(step.node).props[step.property].set(clone(step.value));
        break;
      case "invoke":
        tree
          .get(step.node)
          .props[step.property](step.metadata === undefined ? undefined : { metadata: clone(step.metadata) });
        break;
      case "process_messages":
        processor.process(clone(step.messages));
        break;
      case "dispose":
        current.dispose();
        disposed = true;
        break;
      default:
        throw new Error(`Unknown resolve_nodes op '${step.op}'`);
    }
    const fresh = new Set([...created].filter((node) => !known.has(node)));
    check(step.expect, tree, fresh);
    tree = disposed ? new Map() : positions(surface()?.root);
  }
  return errors;
}
