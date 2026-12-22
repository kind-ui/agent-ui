import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { parse } from "yaml";

// The A2UI conformance harness: reads the shared YAML suites the way their implementation guide asks
// (`conformance/conformance_harness_implementation_guide.md`): unknown keys fail a case, `expectError` is read at
// case, step and expect level, and every case is passed, failed or skipped by name with a reason.

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURES = resolve(here, "../../fixtures/a2ui");

/** The A2UI tree the suites read: the copied fixtures, else a checkout named by `A2UI_ROOT`. */
export const A2UI_ROOT = process.env.A2UI_ROOT ?? (existsSync(FIXTURES) ? FIXTURES : "/private/tmp/a2ui-src");

export const repoPath = (path) => join(A2UI_ROOT, path);
export const conformancePath = (path) => join(A2UI_ROOT, "conformance", path);
export const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
export const loadSuite = (suite) => parse(readFileSync(conformancePath(`core/${suite}.yaml`), "utf8"));

export const clone = (value) => (value === undefined ? undefined : structuredClone(value));

const CASE_META = new Set(["name", "description", "features"]);

/** Fails on any key `allowed` doesn't list, as the guide's strict dispatch rule asks. */
export function assertKnownKeys(object, allowed, where) {
  if (object === undefined || object === null || typeof object !== "object") return;
  for (const key of Object.keys(object)) {
    if (!allowed.has(key) && !CASE_META.has(key)) throw new Error(`Unknown key '${key}' in ${where}`);
  }
}

export const keys = (...names) => new Set(names);

const CATEGORY_BY_NAME = {
  A2uiDataError: "DataError",
  A2uiExpressionError: "ExpressionError",
  A2uiValidationError: "ValidationError",
  A2uiIntegrityError: "IntegrityError",
  A2uiRecursionError: "RecursionError",
  A2uiCatalogError: "CatalogError",
  A2uiStateError: "StateError",
};

// A category accepts its subclasses: an integrity or recursion failure is a validation failure too.
const ACCEPTS = {
  ValidationError: ["ValidationError", "IntegrityError", "RecursionError"],
  IntegrityError: ["IntegrityError", "RecursionError"],
  ParseError: ["ParseError", "ExpressionError"],
  A2uiCatalogError: ["CatalogError"],
};

export const categoryOf = (error) => error?.category ?? CATEGORY_BY_NAME[error?.name];

const normalize = (text) => String(text ?? "").replaceAll('"', "'");

/** Checks a thrown error, and the renderer error envelope reported with it, against an `expectError`. */
export function assertError(error, expected, reported) {
  assert.ok(error, `expected ${expected.category ?? expected.code ?? "an error"}, nothing was thrown`);
  const category = categoryOf(error);
  if (expected.category) {
    const accepted = ACCEPTS[expected.category] ?? [expected.category];
    assert.ok(
      accepted.includes(category),
      `expected ${expected.category}, got ${category ?? error.name}: ${error.message}`,
    );
  }
  const report = reported?.error;
  if (expected.code !== undefined) {
    assert.ok(
      error.code === expected.code || report?.code === expected.code,
      `expected code ${expected.code}, got ${error.code ?? report?.code}: ${error.message}`,
    );
  }
  for (const field of ["surfaceId", "path", "functionCallId"]) {
    if (expected[field] === undefined) continue;
    const actual = error[field] ?? report?.[field] ?? (field === "surfaceId" ? "" : undefined);
    assert.equal(actual, expected[field], `${field} of ${error.message}`);
  }
  if (expected.message) {
    assert.ok(
      normalize(error.message).includes(normalize(expected.message)),
      `expected a message with '${expected.message}', got '${error.message}'`,
    );
  }
  // An error without details of its own is one detail: its path, code and surface.
  const details = error.details ?? [
    { path: error.path, code: error.code, surfaceId: error.surfaceId, message: error.message },
  ];
  for (const detail of expected.details ?? []) {
    assert.ok(
      details.some(
        (each) =>
          (detail.path === undefined || each.path === detail.path) &&
          (detail.code === undefined || each.code === detail.code) &&
          (detail.surfaceId === undefined || each.surfaceId === detail.surfaceId) &&
          (detail.message === undefined || normalize(each.message).includes(normalize(detail.message))),
      ),
      `expected a detail ${JSON.stringify(detail)}, got ${JSON.stringify(details)}`,
    );
  }
  const envelope = expected.rendererError;
  if (envelope) {
    assert.ok(reported, "expected a renderer error envelope, none was reported");
    if (envelope.version !== undefined) assert.equal(reported.version, envelope.version);
    const want = envelope.error ?? {};
    for (const field of ["code", "surfaceId", "path", "functionCallId"]) {
      if (want[field] !== undefined) assert.equal(report[field], want[field], `rendererError.error.${field}`);
    }
    if (want.functionCallId !== undefined) assert.equal(report.surfaceId, undefined);
    if (want.message !== undefined) {
      assert.ok(
        normalize(report.message).includes(normalize(want.message)),
        `expected a renderer error message with '${want.message}', got '${report.message}'`,
      );
    }
  }
}

export const expectErrorOf = (object) => object?.expectError ?? object?.expect_error;

/** Runs `run`, expecting it to throw what `expected` names, or not to throw when there's no expectation. */
export function expectOutcome(run, expected, reported = () => undefined) {
  let error;
  try {
    run();
  } catch (caught) {
    error = caught;
  }
  if (!expected) {
    if (error) throw error;
    return false;
  }
  assertError(error, expected, reported());
  return true;
}

export const deepEqual = (actual, expected, message) =>
  assert.ok(
    isDeepStrictEqual(actual, expected),
    `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
  );

/** The protocol version a case states, at its top level or under `catalog`, else `undefined`. */
export const versionOf = (testCase) => testCase.protocolVersion ?? testCase.catalog?.protocolVersion;

/**
 * Runs every case of a suite. `handlers` maps an action to its runner; `skips` maps a case name to the reason it
 * isn't run. Returns the case names that passed, the skips with their reasons, and the failures.
 */
export async function runSuite(suite, handlers, skipFor) {
  const cases = loadSuite(suite);
  assert.ok(cases.length > 0, `${suite} has no cases`);
  const result = { passed: [], skipped: [], failed: [] };
  for (const testCase of cases) {
    const reason = skipFor(testCase);
    if (reason) {
      result.skipped.push({ name: testCase.name, reason });
      continue;
    }
    const handler = handlers[testCase.action];
    try {
      if (!handler) throw new Error(`Unknown action '${testCase.action}' in ${suite}#${testCase.name}`);
      await handler(testCase);
      result.passed.push(testCase.name);
    } catch (error) {
      result.failed.push({ name: testCase.name, error });
    }
  }
  return result;
}
