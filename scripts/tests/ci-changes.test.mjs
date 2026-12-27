import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { classify, isRelease } from "../ci-changes.mjs";

const none = { code: false, browser: false, docs: false };
const all = { code: true, browser: true, docs: true };

test("prose outside the docs site runs nothing", () =>
  assert.deepEqual(classify(["docs/superpowers/plans/x.md", ".agents/skills/x/SKILL.md"]), none));

test("docs content runs only the docs job", () =>
  assert.deepEqual(classify(["apps/docs/content/docs/step.mdx", "README.md"]), { ...none, docs: true }));

test("Markdown-only changes skip browsers even in CI and package directories", () =>
  assert.equal(
    classify([".github/CI.md", "packages/agent-ui/src/core/README.md", "tests/browser/guide.mdx"]).browser,
    false,
  ));

test("a component runs the code and browser jobs", () =>
  assert.deepEqual(classify(["packages/agent-ui/src/react/step.tsx"]), { ...all, docs: false }));

test("the lockfile runs everything", () => assert.deepEqual(classify(["package-lock.json"]), all));

test("a change to CI runs everything", () => {
  assert.deepEqual(classify([".github/workflows/ci.yml"]), all);
  assert.deepEqual(classify(["scripts/ci-changes.mjs"]), all);
});

test("tooling and unknown files run the code jobs", () => {
  assert.deepEqual(classify(["scripts/build-registry.mjs"]), { ...none, code: true });
  assert.deepEqual(classify(["some-new-config.json"]), { ...none, code: true });
});

test("a diff that can't be read runs everything", () => {
  const output = execFileSync("node", ["scripts/ci-changes.mjs", "no-such-ref", "HEAD"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  assert.equal(output, "code=true\nbrowser=true\ndocs=true\nrelease=false\n");
});

test("only a changed package version is a release", () => {
  assert.equal(isRelease("0.9.0", "0.10.0"), true);
  assert.equal(isRelease("0.9.0", "0.9.0"), false);
  assert.equal(isRelease(undefined, "0.10.0"), false);
  assert.equal(isRelease("0.9.0", undefined), false);
});
