import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("local packing stamps the published manifest without editing the source package", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pack-local-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const manifest = join(dir, "package.json");
  const original = '{"name":"agent-ui-pack-test","version":"0.12.0","files":["index.js"]}';
  writeFileSync(manifest, original);
  writeFileSync(join(dir, "index.js"), "export const value = 1;\n");
  const pack = () => {
    const file = execFileSync(process.execPath, ["scripts/pack-local.mjs", dir, dir], {
      encoding: "utf8",
    }).trim();
    return JSON.parse(execFileSync("tar", ["-xOf", file, "package/package.json"], { encoding: "utf8" }));
  };
  const first = pack();
  assert.match(first.version, /^0\.12\.0-local\.[a-f0-9]+$/);
  writeFileSync(join(dir, "index.js"), "export const value = 2;\n");
  assert.notEqual(pack().version, first.version);
  assert.equal(readFileSync(manifest, "utf8"), original);
});
