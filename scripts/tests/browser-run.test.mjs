import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const runner = fileURLToPath(new URL("../test-browser.mjs", import.meta.url));
const playwright = import.meta.resolve("@playwright/test");
// A git hook sets GIT_DIR and friends, which would point these git calls at the repository running the hook.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), "kind-browser-test-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const cwd = join(directory, "repo");
  mkdirSync(cwd);
  const git = (...args) => {
    const result = spawnSync("git", args, { cwd, encoding: "utf8", env });
    assert.equal(result.status, 0, result.stderr);
  };
  git("init", "-q");
  writeFileSync(
    join(cwd, "playwright.config.mjs"),
    "export default { testDir: '.', reporter: 'list', projects: [{ name: 'alpha' }] };",
  );
  writeFileSync(
    join(cwd, "guard.spec.mjs"),
    `import { test, expect } from ${JSON.stringify(playwright)};
import { spawnSync } from "node:child_process";
test("selected", ({}, info) => expect(info.config.workers).toBe(Number(process.env.EXPECT_WORKERS)));
test("excluded", () => { throw new Error("This test should not run"); });
test("--list", () => { throw new Error("This test should not run"); });
test("overlap", () => {
  const other = spawnSync(process.execPath, [${JSON.stringify(runner)}, "--grep", "^never$"], {
    cwd: process.env.OTHER_WORKTREE, encoding: "utf8",
    env: { ...process.env, TMPDIR: process.env.OTHER_WORKTREE },
  });
  expect(other.status, other.stderr).toBe(1);
  expect(other.stderr).toContain("Another local browser run");
});`,
  );
  return {
    cwd,
    directory,
    git,
    run: (args, extra = {}) =>
      spawnSync(process.execPath, [runner, ...args], {
        cwd,
        encoding: "utf8",
        env: { ...env, CI: "", KIND_BROWSER_UNGUARDED: "", ...extra },
        timeout: 60_000,
      }),
  };
}

test("local preflight refuses an oversized selection without running its test bodies", (t) => {
  const { run } = fixture(t);
  const args = ["--grep", "excluded", "--repeat-each=251"];
  const blocked = run(args);
  assert.equal(blocked.status, 1, blocked.stderr);
  assert.match(blocked.stderr, /selected 251 tests.*limit is 250/);
  assert.doesNotMatch(blocked.stdout, /Running 251 tests/);
  const listed = run([...args, "--list"]);
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /Total: 251 tests/);
  const literalFlag = run(["--grep", "--list", "--repeat-each=251", "-j", "1", "-x"]);
  assert.equal(literalFlag.status, 1, literalFlag.stderr);
  assert.match(literalFlag.stderr, /selected 251 tests/);
});

test("local runs keep the selected tests and default to two workers unless overridden", (t) => {
  const { run } = fixture(t);
  for (const [args, env] of [
    [[], { EXPECT_WORKERS: "2" }],
    [["-j", "1"], { EXPECT_WORKERS: "1" }],
  ]) {
    const result = run(
      ["--grep", " selected$", "--project", "alpha", "--reporter=line", "guard.spec.mjs", ...args],
      env,
    );
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.match(result.stdout, /1 passed/);
  }
});

test("local preflight counts a literal -- grep value without running test bodies", (t) => {
  const { run } = fixture(t);
  const result = run(["--repeat-each=251", "-j", "1", "-x", "--grep", "--", "guard.spec.mjs"]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /selected 251 tests.*limit is 250/);
  assert.doesNotMatch(result.stdout + result.stderr, /Running 251 tests|This test should not run/);
});

test("preflight refuses focused tests instead of counting a potentially different shard", (t) => {
  const { cwd, run } = fixture(t);
  writeFileSync(
    join(cwd, "focus.spec.mjs"),
    `import { test } from ${JSON.stringify(playwright)}; test.only("focused", () => {});`,
  );
  const result = run(["focus.spec.mjs", "--shard=1/2"]);
  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, /focused with '\.only' is not allowed/);
});

test("CI and the explicit override can run an oversized selection", (t) => {
  const { run } = fixture(t);
  for (const env of [{ CI: "1" }, { KIND_BROWSER_UNGUARDED: "1" }]) {
    const result = run(["--grep", "excluded", "--repeat-each=251", "-j", "1", "-x"], env);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout, /Running 251 tests/);
    assert.match(result.stdout, /This test should not run/);
  }
});

test("a running local test blocks the wrapper in another worktree", (t) => {
  const { directory, git, run } = fixture(t);
  git("add", ".");
  git("-c", "user.name=Test", "-c", "user.email=test@example.test", "commit", "-qm", "Fixture");
  const other = join(directory, "other");
  git("worktree", "add", "--detach", other, "HEAD");
  const args = ["--config", "playwright.config.mjs", "--grep", "overlap"];
  const result = run(args, { OTHER_WORKTREE: other });
  assert.equal(result.status, 0, result.stderr + result.stdout);
});

test("git calls stay in the fixture when a git hook's GIT_DIR points elsewhere", (t) => {
  const decoy = mkdtempSync(join(tmpdir(), "kind-browser-decoy-"));
  t.after(() => rmSync(decoy, { recursive: true, force: true }));
  const clean = Object.fromEntries(Object.entries(env).filter(([name]) => !name.startsWith("NODE_TEST")));
  const git = (...args) => {
    const result = spawnSync("git", args, { cwd: decoy, encoding: "utf8", env: clean });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  git("init", "-q");
  writeFileSync(join(decoy, "kept.txt"), "kept\n");
  git("add", ".");
  git("-c", "user.name=Decoy", "-c", "user.email=decoy@example.test", "commit", "-qm", "Decoy");
  const before = [
    git("rev-parse", "HEAD"),
    git("ls-files", "--stage"),
    git("worktree", "list", "--porcelain"),
  ];
  const result = spawnSync(
    process.execPath,
    ["--test", "--test-name-pattern=^a running local test blocks", fileURLToPath(import.meta.url)],
    { encoding: "utf8", env: { ...clean, GIT_DIR: join(decoy, ".git") }, timeout: 120_000 },
  );
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /# pass 1/);
  assert.deepEqual(
    [git("rev-parse", "HEAD"), git("ls-files", "--stage"), git("worktree", "list", "--porcelain")],
    before,
  );
});
