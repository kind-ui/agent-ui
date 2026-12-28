// Each manifest's specs exist, and its Playwright projects list exactly those files (plan D8).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { manifests, selectedLayers } from "../../registry/layers/index.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));

test("KIND_LAYERS selects layers and refuses unknown ones", () => {
  assert.deepEqual(selectedLayers(""), ["react", "web", "vue", "svelte", "solid"]);
  assert.deepEqual(selectedLayers("solid, react"), ["react", "solid"]);
  assert.throws(() => selectedLayers("angular"), /unknown layer angular/);
});

const fixtureConfig = (layer, project, cold = false) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `import config from "./playwright.config.mjs";
         console.log(JSON.stringify({
           projects: config.projects.map(({ name }) => name),
           servers: config.webServer.map(({ url }) => new URL(url).port),
           warm: config.globalSetup ? JSON.parse(process.env.KIND_FIXTURE_SERVERS) : null,
         }));`,
      ],
      {
        cwd: root,
        encoding: "utf8",
        env: {
          ...process.env,
          KIND_LAYERS: layer,
          KIND_FIXTURE_PROJECT: project,
          KIND_FIXTURE_PORT_BASE: "5990",
          KIND_COLD_RENDER: cold ? "1" : "",
        },
      },
    ),
  );

test("React wave jobs start only their selected fixture mode", () => {
  for (const [layer, port] of [
    ["react", "5990"],
    ["react-strict", "5992"],
  ]) {
    const config = fixtureConfig("react", `wave-*-${layer}`);
    assert.deepEqual(config.servers, [port]);
    assert.ok(config.projects.includes(`wave-6-${layer}`));
    assert.equal(config.projects.includes(layer === "react" ? "wave-6-react-strict" : "wave-6-react"), false);
  }
});

test("manifest wave jobs skip full SSR warm-up, but root jobs keep it and the React reference", () => {
  const wave = fixtureConfig("solid", "wave-*");
  assert.deepEqual(wave.servers, ["5995"]);
  assert.equal(wave.warm[0].ssr, "wave");
  assert.ok(!wave.projects.includes("root-solid"));

  const root = fixtureConfig("solid", "root-*");
  assert.deepEqual(root.servers, ["5990", "5995"]);
  assert.deepEqual(root.projects, ["root-solid"]);
  assert.equal(root.warm.find(({ layer }) => layer === "solid").ssr, "all");
});

test("unscoped and cold runs retain their original server sets", () => {
  for (const project of ["", "unknown-project"]) {
    const local = fixtureConfig("react,solid", project);
    assert.deepEqual(local.servers, ["5990", "5992", "5995"]);
    assert.equal(local.warm.find(({ layer }) => layer === "solid").ssr, "all");
  }

  const cold = fixtureConfig("react,solid", "root-*", true);
  assert.deepEqual(cold.servers, ["5990", "5995"]);
  assert.equal(cold.warm, null);
  assert.ok(cold.projects.includes("wave-1-react"));
});

for (const [layer, { specs }] of Object.entries(manifests))
  test(`${layer} projects run exactly the specs its manifest lists`, () => {
    for (const spec of specs) assert.ok(existsSync(`${root}tests/browser/${spec}`), `${spec} exists`);
    const listed = JSON.parse(
      execFileSync("npx", ["playwright", "test", "--list", "--reporter=json", "--pass-with-no-tests"], {
        cwd: root,
        env: { ...process.env, KIND_LAYERS: layer, KIND_FIXTURE_PORT_BASE: "5990" },
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
      }),
    );
    const files = new Set();
    const visit = (suite) => {
      if (suite.specs?.length) files.add(suite.file);
      for (const child of suite.suites ?? []) visit(child);
    };
    for (const suite of listed.suites) visit(suite);
    assert.deepEqual([...files].sort(), [...specs].sort());
  });
