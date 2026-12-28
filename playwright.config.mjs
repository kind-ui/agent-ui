import { matchesGlob, resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { fixtureIdentity, identityPath } from "./packages/agent-ui/tests/fixtures/identity.mjs";
import { manifests, selectedLayers } from "./registry/layers/index.mjs";

// One fixture server per layer on consecutive ports, reused only when it answers with this worktree's identity, so
// parallel worktrees never test each other's code. A Vue, Svelte or Solid server starts only once its manifest lists
// a spec. Workers load this file again and inherit the base and `KIND_LAYERS` the runner chose.
const allServers = [
  { layer: "react", mode: "development" },
  { layer: "web", mode: "development" },
  { layer: "react", mode: "strict" },
  { layer: "vue", mode: "development" },
  { layer: "svelte", mode: "development" },
  { layer: "solid", mode: "development" },
].map((server, index) => ({ ...server, index }));

const layers = selectedLayers();
const coldRender = process.env.KIND_COLD_RENDER === "1";
const warmUp = !coldRender && (process.env.CI || process.env.KIND_WARMUP !== "0");
const specsOf = (layer) => manifests[layer]?.specs ?? [];

// React and Web run every spec in a wave's folder; the other layers run only the specs their manifest lists, and
// the root-level specs (`parity.spec.ts`, `hydration.spec.ts`) in a `root-<layer>` project.
const nothing = /^$/;
const waves = ["wave-1", "wave-2", "wave-3", "wave-4", "wave-5", "wave-6", "wave-10"];
const testMatchOf = (layer, folder) => {
  if (!manifests[layer]) return `${folder}/**/*.spec.ts`;
  const specs = specsOf(layer).filter((spec) =>
    folder ? spec.startsWith(`${folder}/`) : !spec.includes("/"),
  );
  return specs.length ? specs : nothing;
};
const projects = [
  ...layers.flatMap((layer) => [
    ...waves.map((wave) => ({
      name: `${wave}-${layer}`,
      testMatch: testMatchOf(layer, wave),
      layer,
      mode: "development",
    })),
    ...(manifests[layer]
      ? [{ name: `root-${layer}`, testMatch: testMatchOf(layer, ""), layer, mode: "development" }]
      : []),
  ]),
  ...(!coldRender && layers.includes("react")
    ? waves.map((wave) => ({
        name: `${wave}-react-strict`,
        testMatch: `${wave}/**/*.spec.ts`,
        layer: "react",
        mode: "strict",
      }))
    : []),
];

// CI passes the same project glob to the config and to Playwright. Local and cold-render runs stay unscoped.
const projectFilter = process.env.KIND_FIXTURE_PROJECT;
const matched =
  !coldRender && projectFilter ? projects.filter(({ name }) => matchesGlob(name, projectFilter)) : [];
const scoped = matched.length > 0;
const activeProjects = scoped ? matched : projects;
const roots = activeProjects.filter(({ name }) => name.startsWith("root-"));
// `parity.spec.ts` compares each layer with React's page, so a layer that runs it starts React's server too.
const parity = roots.some(({ layer }) => specsOf(layer).includes("parity.spec.ts"));
const servers = allServers.filter(({ layer, mode }) => {
  if (coldRender) return layers.includes(layer) && mode === "development";
  if (layer === "react" && mode === "development" && parity) return true;
  if (manifests[layer] && specsOf(layer).length === 0) return false;
  return activeProjects.some((project) => project.layer === layer && project.mode === mode);
});

async function probe(port, identity) {
  try {
    const response = await fetch(`http://localhost:${port}${identityPath}`, {
      signal: AbortSignal.timeout(2000),
    });
    return (await response.text()) === identity ? "ours" : "taken";
  } catch (error) {
    return error.cause?.code === "ECONNREFUSED" ? "free" : "taken";
  }
}

const ports = (base) =>
  Promise.all(servers.map(({ layer, mode, index }) => probe(base + index, fixtureIdentity(layer, mode))));
const ours = (found) => !coldRender && !process.env.CI && found.every((state) => state === "ours");

async function pickBase() {
  const fixed = process.env.KIND_FIXTURE_PORT_BASE;
  if (fixed !== undefined) {
    const base = Number(fixed);
    if (!Number.isInteger(base) || base < 1 || base > 65530)
      throw new Error(`KIND_FIXTURE_PORT_BASE must be a port number, got "${fixed}"`);
    return { base, reuse: ours(await ports(base)) };
  }
  for (let base = 4310; base < 4310 + 1000; base += 10) {
    const found = await ports(base);
    if (ours(found) || found.every((state) => state === "free")) return { base, reuse: ours(found) };
  }
  throw new Error("no free fixture ports between 4310 and 5310; set KIND_FIXTURE_PORT_BASE");
}

const { base, reuse } = await pickBase();
process.env.KIND_FIXTURE_PORT_BASE = String(base);
process.env.KIND_LAYERS = layers.join(",");
const origin = (index) => `http://localhost:${base + index}`;
const originOf = (layer, mode) =>
  origin(allServers.find((server) => server.layer === layer && server.mode === mode).index);

// `tests/browser/warm-up.ts` reads which servers to warm.
process.env.KIND_FIXTURE_SERVERS = JSON.stringify(
  servers.map(({ layer, index }) => ({
    layer,
    url: origin(index),
    ssr: !scoped || roots.some((project) => project.layer === layer) ? "all" : "wave",
  })),
);

const webServer = servers.map(({ layer, mode, index }) => ({
  command: coldRender
    ? `npx vite preview --config packages/agent-ui/tests/fixtures/${layer}/vite.config.mjs --port ${base + index} --strictPort --outDir ${JSON.stringify(resolve(`artifacts/cold-render/${layer}`))}`
    : `npx vite --config packages/agent-ui/tests/fixtures/${layer}/vite.config.mjs --port ${base + index} --strictPort --mode ${mode}`,
  url: origin(index),
  reuseExistingServer: reuse,
}));

// Each run writes traces into its own folder, since a run clears its output folder as it starts and would delete
// the traces another run is writing. Workers load this file again and inherit the runner's environment.
process.env.KIND_TEST_RUN ??= `${Date.now()}-${process.pid}`;

export default defineConfig({
  testDir: "tests/browser",
  grep: coldRender ? /cold render of a heavy thread/ : undefined,
  outputDir: `artifacts/test-results/${process.env.KIND_TEST_RUN}`,
  forbidOnly: !!process.env.CI,
  // `--shard` splits by test rather than by file, so one long spec file never fills a shard or leaves one empty.
  fullyParallel: true,
  // A test that passes on retry is reported as flaky, not passed.
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: { ...devices["Desktop Chrome"], trace: "retain-on-failure" },
  projects: activeProjects.map(({ name, testMatch, layer, mode }) => ({
    name,
    testMatch,
    use: { baseURL: originOf(layer, mode) },
  })),
  webServer,
  // Runs once the servers answer and before any worker starts.
  globalSetup: warmUp ? "./tests/browser/warm-up.ts" : undefined,
});
