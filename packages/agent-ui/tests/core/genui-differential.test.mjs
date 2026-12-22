import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import {
  isComponentNode,
  MessageProcessor,
  NodeResolver,
  ResolvedBinding,
  STRICT_VALIDATION,
} from "@a2ui/web_core/v1_0";
import { Binding, Node } from "../../dist/core/genui/nodes.js";
import { Processor, preloadChecks } from "../../dist/core/genui/processor.js";
import { createUrlCheck } from "../../dist/core/genui/url-policy.js";
import { basic } from "./genui/handlers.mjs";
import { repoPath } from "./genui/harness.mjs";

// Both engines resolve every check as a message arrives.
await preloadChecks();

// The differential test (design §11): the basic catalog's 43 examples, whole and streamed in 20-character slices,
// through this processor and through `@a2ui/web_core` 0.18.0's `MessageProcessor`, the version the server
// validates with. Each step compares the surfaces both hold: their data, their resolved trees and the errors they
// raise. The oracle runs only here, in tests: it isn't part of `./genui`.

const examples = repoPath("catalogs/basic/v1/examples");
const SLICE = 20;

// A resolved tree by position, the same shape from either engine: bindings as their values, children as
// positions, actions as "action". The oracle lists an optional property the component doesn't set as `null`, and
// this processor leaves it out, so `null` props are left out of both.
//
// The oracle fails two cases of the suites under A2UI's own reference harness that these examples reach:
// `dynamic_string_coercion_numeric_edge_cases` and `dynamic_string_coercion_objects_and_arrays` (a `DynamicString`
// keeps a number or an object as it is). Its `DynamicString` props are read with the suites' rule before comparing.
function tree(root, isNode, isBinding, propsOf, coerce = false, calls = undefined) {
  const out = {};
  const walk = (node, at) => {
    const shown = (value, path) => {
      if (isBinding(value)) return shown(value.value, path);
      if (isNode(value)) {
        walk(value, path);
        return { node: path };
      }
      if (typeof value === "function") return "action";
      if (Array.isArray(value)) return value.map((each, i) => shown(each, `${path}/${i}`));
      if (value && typeof value === "object")
        return Object.fromEntries(
          Object.entries(value).map(([key, each]) => [key, shown(each, `${path}/${key}`)]),
        );
      return value === undefined ? null : value;
    };
    const props = {};
    const strings = basic.components[node.type]?.props ?? {};
    for (const [key, value] of Object.entries(propsOf(node) ?? {})) {
      if (calls?.(node.componentId, key)) continue;
      let each = shown(value, `${at}/${key}`);
      if (coerce && strings[key] === "string" && each !== null && typeof each !== "string")
        each = typeof each === "object" ? JSON.stringify(each) : String(each);
      if (each !== null) props[key] = each;
    }
    out[at] = {
      component: node.componentId,
      type: node.type,
      state: node.state,
      dataPath: node.dataPath,
      props,
    };
  };
  if (root) walk(root, "root");
  return JSON.parse(JSON.stringify(out));
}

// While a surface streams in, the engines differ on a function call whose argument is bound to data that hasn't
// arrived: the oracle leaves it pending when its zod schema for that argument rejects `undefined` (`formatDate`,
// `email`), and this processor calls it with the missing value, as the suites' `*_unset_binding` cases require of
// `formatNumber` and `pluralize`. Mid-stream, props that call a function and check results are left out; the end of
// the stream compares them all.
const CHECKS = new Set(["isValid", "validationErrors", "validationResults"]);
function streamingCalls(messages) {
  const calls = new Map();
  for (const message of messages)
    for (const component of message.updateComponents?.components ?? message.createSurface?.components ?? [])
      calls.set(
        component.id,
        new Set(Object.keys(component).filter((key) => component[key]?.["@call"] !== undefined)),
      );
  return (id, key) => CHECKS.has(key) || calls.get(id)?.has(key) === true;
}

function ours(config) {
  const errors = [];
  const processor = new Processor({
    catalogs: [basic],
    validation: config,
    urlCheck: createUrlCheck({ type: "permissive" }),
    onError: (message) => errors.push(message.error.code),
  });
  return {
    errors,
    process: (messages) => processor.process(messages),
    snapshot: (calls) =>
      Object.fromEntries(
        [...processor.surfaces].map(([id, surface]) => [
          id,
          {
            sendDataModel: surface.sendDataModel,
            data: JSON.parse(JSON.stringify(surface.data.get("/"))),
            tree: tree(
              surface.root,
              (value) => value instanceof Node,
              (value) => value instanceof Binding,
              (node) => node.props,
              false,
              calls,
            ),
          },
        ]),
      ),
  };
}

// The oracle reads a quoted run in a `formatDate` pattern as tokens ("'at'" prints "'PMt'"), where Unicode date
// patterns (UTS #35) print it as written. Its formatter runs on the unquoted runs only, so it still checks ours.
const formatDate = basicCatalog.functions.get("formatDate");
const formatRuns = formatDate.execute;
formatDate.execute = (args) =>
  !String(args.format ?? "").includes("'")
    ? formatRuns(args)
    : String(args.format)
        .split(/('(?:[^']|'')*'?)/)
        .map((run) =>
          run === "''"
            ? "'"
            : run.startsWith("'")
              ? run.slice(1, run.length > 1 && run.endsWith("'") ? -1 : undefined).replaceAll("''", "'")
              : run && formatRuns({ ...args, format: run }),
        )
        .join("");

function oracle(config) {
  const errors = [];
  const processor = new MessageProcessor([basicCatalog], undefined, {
    version: "1.0",
    ...(config && { validationConfig: config }),
    errorHandler: (message) => errors.push(message.error.code),
  });
  return {
    errors,
    process: (messages) => processor.processMessages(messages),
    snapshot: (calls) =>
      Object.fromEntries(
        [...processor.model.surfacesMap].map(([id, surface]) => {
          const resolver = new NodeResolver(surface, surface.defaultCatalog);
          try {
            return [
              id,
              {
                sendDataModel: surface.sendDataModel,
                data: JSON.parse(JSON.stringify(surface.dataModel.get("/"))),
                tree: tree(
                  resolver.rootNode.value,
                  isComponentNode,
                  (value) => value instanceof ResolvedBinding,
                  (node) => node.props.value,
                  true,
                  calls,
                ),
              },
            ];
          } finally {
            resolver.dispose();
          }
        }),
      ),
  };
}

// Runs a step on both engines: each must throw or not alike, then hold the same surfaces.
function step(engines, messages, label, calls) {
  const outcome = (engine) => {
    try {
      engine.process(structuredClone(messages));
      return "accepted";
    } catch (error) {
      return `rejected: ${error.category ?? error.name}`;
    }
  };
  for (const engine of engines) engine.errors.length = 0;
  const [mine, theirs] = engines.map(outcome);
  assert.equal(mine.split(":")[0], theirs.split(":")[0], `${label}: ${mine} here, ${theirs} in the oracle`);
  assert.deepEqual(engines[0].errors, engines[1].errors, `${label}: reported errors differ`);
  assert.deepEqual(engines[0].snapshot(calls), engines[1].snapshot(calls), `${label}: surfaces differ`);
}

const files = readdirSync(examples).filter((name) => name.endsWith(".json"));

test("the basic catalog has 43 examples", () => assert.equal(files.length, 43));

for (const name of files) {
  const { messages } = JSON.parse(readFileSync(`${examples}/${name}`, "utf8"));

  test(`differential: ${name}, whole, strict`, () => {
    step([ours({}), oracle(STRICT_VALIDATION)], messages, name);
  });

  test(`differential: ${name}, 20-character slices`, () => {
    // The messages as JSON Lines, read 20 characters at a time; each line that completes is processed.
    const engines = [ours(undefined), oracle(undefined)];
    const text = `${messages.map((message) => JSON.stringify(message)).join("\n")}\n`;
    const seen = [];
    let buffer = "";
    for (let at = 0; at < text.length; at += SLICE) {
      buffer += text.slice(at, at + SLICE);
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        seen.push(JSON.parse(line));
        const last = seen.length === messages.length;
        step(engines, [seen.at(-1)], `${name} at ${at + SLICE}`, last ? undefined : streamingCalls(seen));
      }
    }
    assert.equal(buffer, "");
  });
}
