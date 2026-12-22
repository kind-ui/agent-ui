import assert from "node:assert/strict";

import { ExpressionParser } from "@a2ui/web_core/expressions";
import { DataModel } from "@a2ui/web_core/state";
import { compileCatalog } from "../../../dist/core/genui/catalog.js";
import { evaluate, resolvePath } from "../../../dist/core/genui/evaluate.js";
import { Binding, Node, runAction } from "../../../dist/core/genui/nodes.js";
import { Processor } from "../../../dist/core/genui/processor.js";

import { createUrlCheck, redactUrl } from "../../../dist/core/genui/url-policy.js";
import {
  assertError,
  assertKnownKeys,
  clone,
  deepEqual,
  expectErrorOf,
  expectOutcome,
  keys,
  readJson,
  repoPath,
  versionOf,
} from "./harness.mjs";
import { resolveNodes } from "./nodes.mjs";

// One runner per conformance action, reading the case shapes `conformance/README.md` describes.

export const BASIC_ID = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";
export const basicDocument = readJson(repoPath("catalogs/basic/v1/catalog.json"));
export const basic = compileCatalog(basicDocument);

const STRICT = {};
const RELAXED = { allowMissingRoot: true, allowDanglingReferences: true, allowOrphanComponents: true };
const ERROR_KEYS = keys(
  "category",
  "code",
  "message",
  "surfaceId",
  "path",
  "functionCallId",
  "details",
  "rendererError",
);

/** Catalog documents a case declares, compiled; a stub with no components is an empty catalog with that id. */
function declaredCatalogs(testCase) {
  const documents = [];
  const fromFile = (path) => {
    const document = readJson(repoPath(path));
    return { protocolVersion: /\/v0_9/.test(path) ? "v0.9" : "1.0", ...document };
  };
  for (const path of testCase.catalogPaths ?? []) documents.push(fromFile(path));
  if (testCase.catalogPath) documents.push(fromFile(testCase.catalogPath));
  const inline = testCase.catalog?.catalogSchema ?? testCase.catalog;
  if (inline && (inline.components || inline.functions))
    documents.push({ protocolVersion: testCase.catalog.protocolVersion ?? "1.0", ...inline });
  for (const each of testCase.catalogs ?? []) documents.push({ protocolVersion: "1.0", ...each });
  return documents.map((document) => {
    const spec = compileCatalog(document);
    spec.version = String(document.protocolVersion).replace(/^v/, "");
    return spec;
  });
}

const expectsCatalogError = (testCase) =>
  [testCase, ...(testCase.steps ?? [])].some((each) => {
    const error = expectErrorOf(each);
    return error?.category === "CatalogError";
  });

function* messagesOf(testCase) {
  const walk = function* (value) {
    if (Array.isArray(value)) for (const each of value) yield* walk(each);
    else if (value && typeof value === "object") {
      if (Array.isArray(value.messages)) yield* walk(value.messages);
      else yield value;
    }
  };
  yield* walk(testCase.messages ?? testCase.payload);
  for (const step of testCase.steps ?? []) yield* walk(step.messages ?? step.payload ?? step.message);
}

/**
 * The catalogs a case's processor holds: the basic catalog (also as `basic`), the ones the case declares, and, as
 * the harness guide suggests for a stricter runner, the first declared one again under any other catalog id its
 * `createSurface` messages name, unless the missing catalog is what the case checks.
 */
export function catalogsFor(testCase) {
  const declared = declaredCatalogs(testCase);
  const all = new Map([[BASIC_ID, basic]]);
  for (const spec of declared) all.set(spec.id, spec);
  const alias = (id, from) => all.set(id, { ...from, id });
  if (!all.has("basic")) alias("basic", basic);
  if (!expectsCatalogError(testCase))
    for (const message of messagesOf(testCase)) {
      const id = message.createSurface?.catalogId;
      if (typeof id === "string" && !all.has(id) && !id.includes("unknown") && !id.includes("missing"))
        alias(id, declared[0] ?? basic);
    }
  return [...all.values()];
}

/** A processor for a case, recording what it reports. */
export function processorFor(testCase, options = {}) {
  const reported = [];
  const actions = [];
  const warnings = [];
  const processor = new Processor({
    catalogs: catalogsFor(testCase),
    onError: (message) => reported.push(message),
    onAction: (message) => actions.push(message),
    onWarning: (warning) => warnings.push(warning),
    ...options,
  });
  const errors = [];
  const report = processor.report.bind(processor);
  processor.report = (error) => {
    errors.push(error);
    report(error);
  };
  return { processor, reported, actions, warnings, errors };
}

const withVersion = (messages, version) =>
  version === undefined
    ? messages
    : messages.map((message) =>
        message &&
        typeof message === "object" &&
        !Array.isArray(message) &&
        !("version" in message) &&
        !("messages" in message)
          ? { version, ...message }
          : message,
      );

const stepMessages = (step) =>
  step.messages ??
  (Array.isArray(step.payload)
    ? step.payload
    : step.payload
      ? [step.payload]
      : step.message
        ? [step.message]
        : []);

const unwrap = (value) =>
  value instanceof Binding
    ? unwrap(value.value)
    : value instanceof Node
      ? value.componentId
      : Array.isArray(value)
        ? value.map(unwrap)
        : value && typeof value === "object"
          ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, unwrap(each)]))
          : value;

/** Every mounted node, by component id, instance id and `<componentId>_<index>` for template items. */
function nodesOf(surface) {
  const nodes = new Map();
  const walk = (node) => {
    if (!node) return;
    if (!nodes.has(node.componentId)) nodes.set(node.componentId, node);
    nodes.set(node.instanceId, node);
    const index = node.dataPath.split("/").at(-1);
    if (/^\d+$/.test(index ?? "")) nodes.set(`${node.componentId}_${index}`, node);
    for (const child of node.childNodes) walk(child);
  };
  walk(surface.root);
  return nodes;
}

// Scalars compare as strings, since a suite writes `5` for `"5"`; structures compare as JSON.
const sameValue = (actual, expected) =>
  (actual !== null && typeof actual === "object") || (expected !== null && typeof expected === "object")
    ? JSON.stringify(actual) === JSON.stringify(expected)
    : String(actual) === String(expected);

const SURFACE_KEYS = keys(
  "components",
  "dataModel",
  "exists",
  "isValid",
  "metadata",
  "sendDataModel",
  "validationErrors",
  "validationResult",
  "validationResults",
);

export function assertSurfaces(processor, expect) {
  assertKnownKeys(expect, keys("surfaces"), "expect");
  for (const [id, want] of Object.entries(expect?.surfaces ?? {})) {
    assertKnownKeys(want, SURFACE_KEYS, `expect.surfaces.${id}`);
    const surface = processor.surfaces.get(id);
    if (want.exists === false) {
      assert.equal(surface, undefined, `surface ${id} should not exist`);
      continue;
    }
    assert.ok(surface, `surface ${id} should exist`);
    if (want.sendDataModel !== undefined) assert.equal(surface.sendDataModel, want.sendDataModel);
    if (want.dataModel !== undefined)
      deepEqual(JSON.parse(JSON.stringify(surface.data.get("/"))), want.dataModel, `${id} data model`);
    if ("metadata" in want) deepEqual(surface.metadata ?? null, want.metadata, `${id} metadata`);
    const nodes = nodesOf(surface);
    if (want.components) {
      const list = Array.isArray(want.components)
        ? want.components
        : Object.entries(want.components).map(([key, body]) => ({ id: key, ...body }));
      for (const expected of list) {
        const node = nodes.get(expected.id);
        const component = surface.components.get(expected.id);
        assert.ok(node || component, `surface ${id} has no component ${expected.id}`);
        if (expected.component) assert.equal(node ? node.type : component.type, expected.component);
        const props = node?.state === "resolved" ? node.props : (component?.props ?? {});
        for (const [key, value] of Object.entries(expected)) {
          if (key === "id" || key === "component") continue;
          if (key === "@metadata") {
            deepEqual((node ? node.metadata : component.metadata) ?? null, value, `${expected.id} metadata`);
            continue;
          }
          const actual = unwrap(props[key]);
          assert.ok(
            sameValue(actual, value),
            `${expected.id}.${key}: expected ${JSON.stringify(value)}, got ${JSON.stringify(actual)}`,
          );
        }
      }
      if (Array.isArray(want.components) && list.every((each) => surface.components.has(each.id)))
        assert.equal(surface.components.size, list.length, `surface ${id} component count`);
    }
    const propsOf = (componentId) => nodes.get(componentId)?.props ?? {};
    const perComponent = (value, check) => {
      if (Array.isArray(value) || typeof value !== "object" || value === null || "valid" in value)
        check("root", value);
      else for (const [componentId, each] of Object.entries(value)) check(componentId, each);
    };
    if (want.isValid !== undefined) perComponent(want.isValid, (c, v) => assert.equal(propsOf(c).isValid, v));
    if (want.validationErrors !== undefined)
      perComponent(want.validationErrors, (c, v) =>
        deepEqual(propsOf(c).validationErrors, v, `${c} validationErrors`),
      );
    if (want.validationResults !== undefined)
      perComponent(want.validationResults, (c, v) =>
        deepEqual(propsOf(c).validationResults, v, `${c} validationResults`),
      );
    if (want.validationResult !== undefined)
      perComponent(want.validationResult, (c, v) => {
        const first = propsOf(c).validationResults?.[0];
        for (const field of ["valid", "message", "code", "severity"])
          if (v[field] !== undefined)
            assert.equal(first?.[field], v[field], `${c} validationResult.${field}`);
      });
  }
}

const configOf = (testCase) =>
  testCase.validationConfig
    ? { ...STRICT, ...testCase.validationConfig }
    : testCase.strictMode
      ? STRICT
      : undefined;

// Runs one step's messages, expecting what `expected` names. A `validate` case also counts an error reported while
// the tree resolved, such as a binding to a bad path, as the step's.
function runStep(context, messages, expected, call, resolving) {
  const { processor, reported, errors } = context;
  reported.length = 0;
  errors.length = 0;
  let thrown;
  try {
    processor.process(messages, call);
  } catch (error) {
    thrown = error;
  }
  if (resolving) thrown ??= errors[0];
  if (!expected) {
    if (thrown) throw thrown;
    return;
  }
  if (typeof expected === "string") {
    assert.ok(thrown, `expected an error like '${expected}', nothing was thrown`);
    assert.ok(
      new RegExp(expected, "i").test(thrown.message),
      `expected '${expected}', got '${thrown.message}'`,
    );
    return;
  }
  assertKnownKeys(expected, ERROR_KEYS, "expectError");
  assertError(thrown, expected, reported.at(-1));
}

function processMessages(testCase, strictDefault) {
  assertKnownKeys(
    testCase,
    keys(
      "action",
      "catalog",
      "catalogPaths",
      "catalogs",
      "expect",
      "expectError",
      "expect_error",
      "messages",
      "payload",
      "protocolVersion",
      "steps",
      "strictMode",
      "validationConfig",
      "expectValid",
    ),
    testCase.action,
  );
  const config = strictDefault ? (testCase.strictMode === false ? RELAXED : STRICT) : configOf(testCase);
  const context = processorFor(testCase, { validation: config });
  const version = versionOf(testCase);
  const steps = testCase.steps ?? [
    {
      messages: testCase.messages ?? testCase.payload,
      expect: testCase.expect,
      expectError: expectErrorOf(testCase),
    },
  ];
  steps.forEach((step, i) => {
    assertKnownKeys(
      step,
      keys("messages", "payload", "message", "expect", "expectError", "expect_error", "validationConfig"),
      "step",
    );
    const last = i === steps.length - 1;
    const expected = expectErrorOf(step) ?? (last ? expectErrorOf(testCase) : undefined);
    const messages = stepMessages(step);
    const call = step.validationConfig ? { validation: { ...STRICT, ...step.validationConfig } } : undefined;
    const input = Array.isArray(messages) ? withVersion(clone(messages), version) : clone(messages);
    runStep(context, input, expected, call, strictDefault);
    const expect = step.expect ?? (last && !expected ? testCase.expect : undefined);
    if (expect) assertSurfaces(context.processor, expect);
  });
}

function dataModel(testCase) {
  assertKnownKeys(testCase, keys("action", "catalog", "initial", "watch", "steps", "expect"), "data_model");
  const model = new DataModel(clone(testCase.initial ?? {}));
  const observers = (testCase.watch ?? []).map((path) => {
    const observer = { path, count: 0 };
    observer.subscription = model.subscribe(path, () => observer.count++);
    return observer;
  });
  let lastSet;
  for (const step of testCase.steps ?? []) {
    for (const observer of observers) observer.count = 0;
    const expected = expectErrorOf(step);
    const run = () => {
      switch (step.op) {
        case "get": {
          const value = model.get(step.path);
          if (step.expect_absent) assert.equal(value, undefined);
          if (step.expect_type === "list") assert.ok(Array.isArray(value));
          if (step.expect_type === "object")
            assert.ok(value && typeof value === "object" && !Array.isArray(value));
          if (step.expect !== undefined) deepEqual(value, step.expect, `get ${step.path}`);
          return;
        }
        case "set":
          lastSet = clone(step.value);
          model.set(step.path, lastSet);
          return;
        case "mutate_input": {
          // Changes the value the last `set` handed over, which the model must not see.
          const tokens = step.path.split("/").filter(Boolean);
          const last = tokens.pop();
          let target = lastSet;
          for (const token of tokens) target = target[token];
          target[last] = clone(step.value);
          return;
        }
        case "delete":
          model.set(step.path, undefined);
          return;
        case "dispose":
          model.dispose();
          return;
        default:
          throw new Error(`Unknown data_model op '${step.op}'`);
      }
    };
    assertKnownKeys(
      step,
      keys(
        "op",
        "path",
        "value",
        "expect",
        "expect_absent",
        "expect_type",
        "expect_notified",
        "expect_values",
        "expect_error",
      ),
      "data_model step",
    );
    if (expected) {
      let error;
      try {
        run();
      } catch (caught) {
        error = caught;
      }
      assertError(error, { ...expected, message: undefined }, undefined);
      if (expected.message)
        assert.ok(error.message.toLowerCase().includes(expected.message.toLowerCase()), error.message);
      continue;
    }
    run();
    if (step.expect_notified)
      deepEqual(
        observers.flatMap((observer) => Array(observer.count).fill(observer.path)).sort(),
        [...step.expect_notified].sort(),
        "notified",
      );
    for (const [path, value] of Object.entries(step.expect_values ?? {}))
      deepEqual(
        observers.find((observer) => observer.path === path).subscription.value,
        value,
        `value at ${path}`,
      );
  }
  if (testCase.expect !== undefined) deepEqual(model.get("/"), testCase.expect, "data model");
}

function resolvePathCase(testCase) {
  assertKnownKeys(testCase, keys("action", "catalog", "args", "expect", "expectError"), "resolve_path");
  assertKnownKeys(testCase.args, keys("path", "contextPath", "context_path"), "resolve_path.args");
  const actual = resolvePath(
    testCase.args.path ?? "",
    testCase.args.contextPath ?? testCase.args.context_path ?? "/",
  );
  assert.equal(actual, typeof testCase.expect === "string" ? testCase.expect : testCase.expect.result);
}

const joinLiterals = (parts) =>
  parts
    .reduce((out, part) => {
      if (typeof part === "string" && typeof out.at(-1) === "string") out[out.length - 1] += part;
      else out.push(part);
      return out;
    }, [])
    .filter((part) => part !== "");

function parseExpression(testCase) {
  assertKnownKeys(
    testCase,
    keys("action", "input", "expect", "expect_error", "expectError", "protocolVersion"),
    "parse",
  );
  const parser = new ExpressionParser();
  const expected = expectErrorOf(testCase);
  if (expected) {
    let error;
    try {
      parser.parse(testCase.input);
    } catch (caught) {
      error = caught;
    }
    assertError(error, { category: expected.category }, undefined);
    if (expected.message) assert.match(error.message, new RegExp(expected.message));
    return;
  }
  deepEqual(joinLiterals(parser.parse(testCase.input)), testCase.expect, "parts");
}

// A surface `main` to evaluate a call on, with the case's catalogs and data.
function evaluationSurface(testCase, surfaceId = "main") {
  const context = processorFor(testCase);
  const declared = declaredCatalogs(testCase);
  const catalogId = testCase.surface ? testCase.surface.catalogId : (declared[0]?.id ?? BASIC_ID);
  const createSurface = { surfaceId };
  if (catalogId !== undefined) createSurface.catalogId = catalogId;
  context.processor.process({ version: "1.0", createSurface });
  const surface = context.processor.surfaces.get(surfaceId);
  surface.write("/", clone(testCase.dataModel ?? {}));
  return { ...context, surface };
}

function evaluateFunction(testCase) {
  assertKnownKeys(
    testCase,
    keys(
      "action",
      "args",
      "catalog",
      "catalogId",
      "catalogPaths",
      "catalogs",
      "dataModel",
      "expect",
      "expectError",
      "expect_error",
      "function",
      "protocolVersion",
      "surface",
    ),
    "evaluate_function",
  );
  assertKnownKeys(testCase.surface, keys("catalogId"), "evaluate_function.surface");
  const { surface, errors } = evaluationSurface(testCase);
  const call = { "@call": testCase.function, args: clone(testCase.args ?? {}) };
  if (testCase.catalogId !== undefined) call.catalogId = testCase.catalogId;
  const expected = expectErrorOf(testCase);
  let result;
  let error;
  try {
    result = evaluate(call, { host: surface, path: "/", indexes: [], catalogId: surface.catalogId });
  } catch (caught) {
    error = caught;
  }
  error ??= errors[0];
  if (expected) {
    assertError(error, { category: expected.category, message: expected.message }, undefined);
    return;
  }
  if (error) throw error;
  const actual = result === undefined ? null : JSON.parse(JSON.stringify(result));
  const { expect } = testCase;
  if (
    expect &&
    typeof expect === "object" &&
    Object.keys(expect).length === 1 &&
    "valid" in expect &&
    actual &&
    typeof actual === "object"
  )
    assert.equal(actual.valid, expect.valid);
  else deepEqual(actual, expect, "result");
}

function dispatchAction(testCase) {
  assertKnownKeys(
    testCase,
    keys(
      "action",
      "actionPayload",
      "dataModel",
      "scope",
      "protocolVersion",
      "metadata",
      "expectDispatched",
      "expectDataModel",
      "expectError",
      "surfaceId",
      "sourceComponentId",
      "userActivation",
    ),
    "dispatch_action",
  );
  const { surface, actions } = evaluationSurface(
    { ...testCase, surface: { catalogId: BASIC_ID } },
    testCase.surfaceId ?? "main",
  );
  const opened = [];
  surface.processor.options.openUrl = (url) => opened.push(url);
  const payload = clone(testCase.actionPayload);
  // The shorthand `{name}` is an event's name.
  const raw =
    typeof payload.name === "string" && !payload.event && !payload.functionCall
      ? { event: payload }
      : payload;
  // A scope such as `/items/1` is a template item's, so `@index` reads its last index.
  const scope = testCase.scope ?? "/";
  const indexes = scope
    .split("/")
    .filter((segment) => /^\d+$/.test(segment))
    .map(Number);
  const source = { componentId: testCase.sourceComponentId ?? "source", dataPath: scope, indexes };
  const expected = expectErrorOf(testCase);
  let error;
  try {
    runAction(surface, raw, source, clone(testCase.metadata), testCase.userActivation !== false);
  } catch (caught) {
    error = caught;
  }
  if (expected) {
    assertError(error, { category: expected.category, message: expected.message }, undefined);
    return;
  }
  if (error) throw error;
  const want = testCase.expectDispatched;
  if (want === null || want === undefined) assert.equal(actions.length, 0, "no action dispatched");
  else {
    assert.equal(actions.length, 1, "one action dispatched");
    const { action } = actions[0];
    for (const [key, value] of Object.entries(want)) {
      if (key === "timestampIso8601") assert.ok(!Number.isNaN(Date.parse(action.timestamp)));
      else deepEqual(action[key] ?? null, value, `action.${key}`);
    }
  }
  if (testCase.expectDataModel !== undefined)
    deepEqual(surface.data.get("/"), testCase.expectDataModel, "data model");
}

// Which catalog a component (or a function call) resolves to, the last one checked. A component names its catalog
// with `catalogId` in this suite.
function selectCatalog(testCase) {
  assertKnownKeys(
    testCase,
    keys("action", "args", "catalog", "expectSelected", "expectError"),
    "select_catalog",
  );
  const { surface: options = {}, components, functionCall } = testCase.args;
  assertKnownKeys(
    testCase.args,
    keys("surface", "components", "functionCall", "catalogs"),
    "select_catalog.args",
  );
  const versions = testCase.args.catalogs ?? {};
  const ids = Object.keys(versions).length > 0 ? Object.keys(versions) : (options.supportedCatalogIds ?? []);
  const catalogs = ids.map((id) => ({
    id,
    version: String(versions[id]?.protocolVersion ?? "1.0").replace(/^v/, ""),
    components: {},
    functions: {},
  }));
  const processor = new Processor({ catalogs });
  const surfaceId = options.id ?? "main_surface";
  let selected;
  const select = () => {
    processor.process({
      version: "1.0",
      createSurface: { surfaceId, catalogId: options.defaultCatalogId ?? "basic" },
    });
    const surface = processor.surfaces.get(surfaceId);
    for (const [id, component] of Object.entries(components ?? {}))
      selected = surface.catalog(component.catalogId, surface.catalogId, `Component '${id}'`).id;
    if (functionCall)
      selected = surface.catalog(functionCall.catalogId, surface.catalogId, "Function call").id;
  };
  if (expectOutcome(select, expectErrorOf(testCase))) return;
  assert.equal(selected, testCase.expectSelected);
}

function rendererCapabilities(testCase) {
  assertKnownKeys(
    testCase,
    keys("action", "args", "catalog", "catalogPaths", "catalogs", "expect", "protocolVersion"),
    "capabilities",
  );
  assertKnownKeys(testCase.args, keys("version", "versions", "includeInlineCatalogs"), "capabilities.args");
  const processor = new Processor({ catalogs: declaredCatalogs(testCase) });
  const actual = processor.capabilities();
  for (const [version, want] of Object.entries(testCase.expect)) {
    assertKnownKeys(want, keys("supportedCatalogIds"), `capabilities.expect.${version}`);
    deepEqual([...actual[version].supportedCatalogIds].sort(), [...want.supportedCatalogIds].sort(), version);
  }
}

function rendererDataModel(testCase) {
  assertKnownKeys(
    testCase,
    keys(
      "action",
      "args",
      "catalog",
      "catalogPaths",
      "catalogs",
      "expect",
      "messages",
      "protocolVersion",
      "steps",
    ),
    "data model",
  );
  const { processor } = processorFor(testCase);
  for (const step of testCase.steps ?? [{ messages: testCase.messages }])
    processor.process(clone(step.messages));
  deepEqual(processor.rendererDataModel() ?? null, testCase.expect, "renderer data model");
}

// A suite writes a rewrite as `{prefix}`: an absolute http(s) URL becomes the prefix and the URL percent-encoded,
// and other URLs stay as they are.
function policyOf(policy) {
  const copy = clone(policy);
  for (const [context, rewrite] of Object.entries(copy?.rewrite ?? {}))
    copy.rewrite[context] = (url) =>
      /^https?:/i.test(url) ? `${rewrite.prefix}${encodeURIComponent(url)}` : url;
  return copy;
}

function urlPolicyCheck(testCase) {
  assertKnownKeys(testCase, keys("action", "policy", "steps"), "url_policy_check");
  const policy = policyOf(testCase.policy);
  for (const step of testCase.steps) {
    assertKnownKeys(step, keys("url", "context", "expect", "description"), "url_policy_check step");
    const check = createUrlCheck(policy);
    assert.equal(
      check(step.url, step.context) ?? null,
      step.expect,
      `${step.context} ${JSON.stringify(step.url)}`,
    );
  }
}

function urlPolicyEntries(testCase) {
  assertKnownKeys(testCase, keys("action", "steps"), "url_policy_entries");
  for (const step of testCase.steps) {
    assertKnownKeys(step, keys("entry", "valid", "context", "description"), "url_policy_entries step");
    const policy = { type: "allowlist", [step.context ?? "media"]: [step.entry] };
    let error;
    try {
      createUrlCheck(policy);
    } catch (caught) {
      error = caught;
    }
    assert.equal(error === undefined, step.valid, `entry ${JSON.stringify(step.entry)}`);
  }
}

function urlRedact(testCase) {
  assertKnownKeys(testCase, keys("action", "steps"), "url_redact");
  for (const step of testCase.steps) {
    assertKnownKeys(step, keys("url", "expect", "description"), "url_redact step");
    assert.equal(redactUrl(step.url), step.expect, step.url);
  }
}

function urlPolicyCatalog(testCase) {
  assertKnownKeys(testCase, keys("action", "steps", "protocolVersion"), "url_policy_catalog");
  for (const step of testCase.steps) {
    assertKnownKeys(step, keys("catalog", "valid", "description"), "url_policy_catalog step");
    let error;
    try {
      compileCatalog(clone(step.catalog));
    } catch (caught) {
      error = caught;
    }
    if (step.valid) assert.equal(error, undefined, step.description);
    else assertError(error, { category: "CatalogError" }, undefined);
  }
}

function urlPolicyResolution(testCase) {
  assertKnownKeys(
    testCase,
    keys("action", "protocolVersion", "catalogPaths", "catalogs", "policy", "messages", "steps", "expect"),
    "url_policy_resolution",
  );
  const opened = [];
  const context = processorFor(testCase, {
    urlCheck: createUrlCheck(policyOf(testCase.policy)),
    openUrl: (url) => opened.push(url),
  });
  const check = (expect = {}, dispatched = false) => {
    assertKnownKeys(
      expect,
      keys("components", "warnings", "openedUrls", "errors"),
      "url_policy_resolution.expect",
    );
    const surface = [...context.processor.surfaces.values()][0];
    const nodes = nodesOf(surface);
    for (const [id, props] of Object.entries(expect.components ?? {}))
      for (const [key, value] of Object.entries(props))
        deepEqual(
          JSON.parse(JSON.stringify(unwrap(nodes.get(id)?.props[key]) ?? null)),
          value,
          `${id}.${key}`,
        );
    // An unordered match of exact length; each expectation checks only the keys it names.
    const matchAll = (actual, wanted, what) => {
      assert.equal(actual.length, wanted.length, `${what}: ${JSON.stringify(actual)}`);
      const left = [...actual];
      for (const want of wanted) {
        const i = left.findIndex(
          (each) =>
            (want.code === undefined || each.code === want.code) &&
            (want.surfaceId === undefined || each.surfaceId === want.surfaceId) &&
            (want.message === undefined || new RegExp(want.message).test(each.message)),
        );
        assert.ok(i >= 0, `${what}: nothing matches ${JSON.stringify(want)} in ${JSON.stringify(left)}`);
        left.splice(i, 1);
      }
    };
    if (expect.warnings) matchAll(context.warnings, expect.warnings, "warnings");
    if (dispatched || expect.errors)
      matchAll(
        context.reported.map((each) => each.error),
        expect.errors ?? [],
        "errors",
      );
    if (dispatched || expect.openedUrls) deepEqual(opened, expect.openedUrls ?? [], "opened URLs");
  };
  context.processor.process(clone(testCase.messages));
  check(testCase.expect);
  for (const step of testCase.steps ?? []) {
    assertKnownKeys(step, keys("dispatchAction", "expect", "messages"), "url_policy_resolution step");
    context.warnings.length = 0;
    context.reported.length = 0;
    opened.length = 0;
    if (step.messages) context.processor.process(clone(step.messages));
    if (step.dispatchAction) {
      const { surfaceId, componentId, userActivation } = step.dispatchAction;
      const surface = context.processor.surfaces.get(surfaceId);
      const node = nodesOf(surface).get(componentId);
      if (userActivation === false) {
        try {
          runAction(surface, surface.components.get(componentId).props.action, node, undefined, false);
        } catch (error) {
          surface.report(error);
        }
      } else node.props.action();
    }
    check(step.expect, step.dispatchAction !== undefined);
  }
}

export const handlers = {
  resolve_nodes: resolveNodes,
  process_messages: (testCase) => processMessages(testCase, false),
  validate: (testCase) => processMessages(testCase, true),
  data_model: dataModel,
  resolve_path: resolvePathCase,
  parse_expression_template: parseExpression,
  evaluate_function: evaluateFunction,
  dispatch_action: dispatchAction,
  select_catalog: selectCatalog,
  get_renderer_capabilities: rendererCapabilities,
  get_renderer_data_model: rendererDataModel,
  url_policy_check: urlPolicyCheck,
  url_policy_entries: urlPolicyEntries,
  url_redact: urlRedact,
  url_policy_catalog: urlPolicyCatalog,
  url_policy_resolution: urlPolicyResolution,
};
