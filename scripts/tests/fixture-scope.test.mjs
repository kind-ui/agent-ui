import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));

const fixtureConfig = (layer, project, cold = false) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `import config from "./playwright.config.mjs";
         console.log(JSON.stringify({
           projects: Object.fromEntries(config.projects.map(({ name, use }) => [name, new URL(use.baseURL).port])),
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
          KIND_WARMUP: "",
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
    assert.equal(config.projects[`wave-6-${layer}`], port);
    assert.deepEqual(new Set(Object.values(config.projects)), new Set([port]));
  }
});

test("manifest wave jobs skip full SSR warm-up, but root jobs keep it and the React reference", () => {
  const wave = fixtureConfig("solid", "wave-*");
  assert.deepEqual(wave.servers, ["5995"]);
  assert.equal(wave.warm[0].ssr, "wave");
  assert.equal(wave.projects["root-solid"], undefined);

  const root = fixtureConfig("solid", "root-*");
  assert.deepEqual(root.servers, ["5990", "5995"]);
  assert.deepEqual(root.projects, { "root-solid": "5995" });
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
  assert.equal(cold.projects["wave-1-react"], "5990");
});
