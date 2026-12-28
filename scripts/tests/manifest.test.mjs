import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const pkg = JSON.parse(
  readFileSync(new URL("../../packages/agent-ui/package.json", import.meta.url), "utf8"),
);

test("package manifest follows spec §3", () => {
  assert.deepEqual(Object.keys(pkg.exports).sort(), [
    ".",
    "./adapters/ai-sdk",
    "./adapters/ai-sdk/branches",
    "./adapters/ai-sdk/connection",
    "./adapters/ai-sdk/experimental/agent",
    "./adapters/ai-sdk/experimental/agent/acp",
    "./adapters/ai-sdk/experimental/agent/claude-code",
    "./adapters/ai-sdk/experimental/agent/codex",
    "./adapters/ai-sdk/experimental/genui",
    "./adapters/ai-sdk/experimental/genui/server",
    "./adapters/ai-sdk/harness",
    "./adapters/ai-sdk/internal",
    "./adapters/ai-sdk/threads",
    "./adapters/ai-sdk/usage",
    "./core",
    "./experimental/acp",
    "./experimental/acp/chat",
    "./experimental/genui",
    "./experimental/genui/data-table",
    "./experimental/genui/facts",
    "./experimental/genui/kind",
    "./experimental/genui/surface",
    "./highlight/shiki",
    "./markdown/math",
    "./markdown/mermaid",
    "./styles.css",
    "./testing",
  ]);
  for (const [n, r] of Object.entries(pkg.dependencies)) assert.match(r, /^\d+\.\d+\.\d+(-[\w.]+)?$/, n);
  for (const layer of ["react", "web", "vue", "svelte", "solid"])
    assert.equal(pkg.devDependencies[`@ui-sdk/${layer}`], pkg.dependencies["@ui-sdk/core"], layer);
  assert.equal(pkg.peerDependenciesMeta.ai.optional, true);
  // Generative UI's A2UI libraries are exact, optional peers, never dependencies (spec §3).
  for (const name of ["@a2ui/web_core", "@a2ui/agent"]) {
    assert.equal(pkg.peerDependenciesMeta[name].optional, true, name);
    assert.match(pkg.peerDependencies[name], /^\d+\.\d+\.\d+$/, name);
    assert.equal(pkg.devDependencies[name], pkg.peerDependencies[name], name);
  }
  assert.deepEqual(
    Object.keys(pkg.dependencies).filter((name) => name.startsWith("@a2ui/")),
    [],
  );
  assert.equal(pkg.peerDependencies.react, undefined);
});
