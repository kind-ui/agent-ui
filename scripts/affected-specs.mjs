#!/usr/bin/env node
// Prints the browser specs a change can reach, so CI runs only those on pull requests: "all" when a change
// reaches a fixture page or render file no spec is known to cover, nothing when it reaches neither.
//
//   node scripts/affected-specs.mjs              A pull request's merge commit against its base (HEAD^1).
//   node scripts/affected-specs.mjs main HEAD    Any `git diff` range.
//   node scripts/affected-specs.mjs --ci [--smoke] [range]
//                                                CI's plan (see `ciPlan`), also written to $GITHUB_OUTPUT.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { LAYERS, manifests } from "../registry/layers/index.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = "packages/agent-ui/src/";
const coreIndex = `${src}core/index.ts`;
const layers = "react|web|vue|svelte|solid";
const sourceFile = /\.(tsx?|vue|svelte)$/;
// A layer file reaches the root-level specs (`parity.spec.ts`, `hydration.spec.ts`) its manifest lists; a React one
// reaches those any manifest lists, since parity compares each layer with React.
const layerFile = /^packages\/agent-ui\/(?:src|tests\/fixtures)\/(react|vue|svelte|solid)\/(?:cases\/)?/;
const rootSpecs = (names) =>
  names.filter((spec) => !spec.includes("/")).map((spec) => `tests/browser/${spec}`);

const unrelated = [
  /^(docs|apps\/docs|registry|tests\/types|\.agents|\.claude|\.changeset|\.vscode)\//,
  /^scripts\/(?!affected-specs\.mjs$|run-checks\.mjs$)/,
  /^\.github\/workflows\/(?!ci\.yml$)/,
  /\.mdx?$/,
  /^(LICENSE|biome\.json|size-budget\.json|skills-lock\.json|\.mcp\.json|\.gitignore)$/,
];

const read = (file) => readFileSync(join(root, file), "utf8");

function resolveRelative(from, specifier) {
  const base = posix.join(posix.dirname(from), specifier.replace(/\?.*$/, ""));
  const stem = base.replace(/\.js$/, "");
  return (
    [base, `${stem}.ts`, `${stem}.tsx`, `${stem}/index.ts`].find((file) => existsSync(join(root, file))) ??
    base
  );
}

// Render files and fixtures import core by name through the package; each name leads to the module exporting it.
const coreModules = new Map();
for (const [, names, from] of read(coreIndex).matchAll(
  /export\s*(?:type\s*)?\{([^}]*)\}\s*from\s*"([^"]+)"/g,
)) {
  for (const name of names.split(","))
    coreModules.set(name.replace(/^\s*type\s+/, "").trim(), resolveRelative(coreIndex, from));
}

// Generative UI's experimental subpaths (`@kind-ui/agent-ui/experimental/genui/data-table`), each led to
// its source.
const genuiModules = new Map(
  Object.entries(JSON.parse(read("packages/agent-ui/package.json")).exports)
    .filter(([entry]) => entry.includes("/experimental/genui"))
    .map(([entry, { default: built }]) => [
      `@kind-ui/agent-ui${entry.slice(1)}`,
      built.replace(/^\.\/dist\//, src).replace(/\.js$/, ".ts"),
    ]),
);

// Vue and Svelte files import inside their `<script>` blocks.
const scriptBlocks = (text) =>
  [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");

export function importsOf(file) {
  const text = /\.(vue|svelte)$/.test(file) ? scriptBlocks(read(file)) : read(file);
  const imports = ts
    .preProcessFile(text, true, true)
    .importedFiles.filter(({ fileName }) => fileName.startsWith("."))
    .map(({ fileName }) => resolveRelative(file, fileName));
  for (const [, names, entry] of text.matchAll(
    /import\s*\{([^}]*)\}\s*from\s*"@kind-ui\/agent-ui(\/core)?"/g,
  )) {
    for (const name of names.split(",").map((each) => each.trim())) {
      if (!name || name.startsWith("type ")) continue;
      imports.push(entry ? (coreModules.get(name) ?? coreIndex) : `${src}index.ts`);
    }
  }
  for (const [, entry] of text.matchAll(
    /import\s+(?!type\b)[^;]*?from\s*"(@kind-ui\/agent-ui\/(?:adapters\/ai-sdk\/)?experimental\/genui[^"]*)"/g,
  )) {
    const module = genuiModules.get(entry);
    if (module) imports.push(module);
  }
  // Component styles reach the page through agent-ui.css; credit each to its render files instead.
  const name = file
    .match(/^packages\/agent-ui\/src\/(?:(?:react|web|vue|solid)\/([^/]+)\.tsx?|svelte\/([^/]+)\/index\.ts)$/)
    ?.slice(1)
    .find(Boolean);
  if (name && existsSync(join(root, `${src}styles/${name}.css`))) imports.push(`${src}styles/${name}.css`);
  return imports;
}

function loadGraph() {
  const files = execFileSync("git", ["ls-files", src, "packages/agent-ui/tests", "tests/browser"], {
    cwd: root,
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean);
  const dependents = new Map(files.map((file) => [file, new Set()]));
  for (const file of files) {
    if (!sourceFile.test(file)) continue;
    for (const dependency of importsOf(file)) dependents.get(dependency)?.add(file);
  }
  const specs = new Map(
    files
      .filter((file) => file.endsWith(".spec.ts"))
      .map((spec) => [spec, new Set([...read(spec).matchAll(/[?&]c=([\w-]+)/g)].map((match) => match[1]))]),
  );
  return { dependents, specs };
}

/** The specs `changed` can reach, sorted, or "all" when a file's reach is unknown. */
export function affectedSpecs(changed, { dependents, specs } = loadGraph(), layerManifests = manifests) {
  const affected = new Set();
  for (const file of changed) {
    const layer = file.match(/^registry\/layers\/(\w+)\.mjs$/)?.[1];
    if (layer) {
      if (!layerManifests[layer]) return "all";
      for (const spec of layerManifests[layer].specs) affected.add(`tests/browser/${spec}`);
      continue;
    }
    if (!dependents.has(file)) {
      if (unrelated.some((pattern) => pattern.test(file))) continue;
      return "all";
    }
    const reached = new Set([file]);
    for (const each of reached) for (const dependent of dependents.get(each)) reached.add(dependent);
    const cases = new Set(
      [...reached]
        .map((each) => each.match(new RegExp(`/fixtures/(?:${layers})/cases/([^/.]+)\\.`))?.[1])
        .filter(Boolean),
    );
    const hits = [...specs]
      .filter(([spec, used]) => reached.has(spec) || [...used].some((name) => cases.has(name)))
      .map(([spec]) => spec);
    for (const each of reached) {
      const match = each.match(layerFile);
      if (!match || (each.includes("/tests/fixtures/") && !each.includes("/cases/"))) continue;
      const listed = match[1] === "react" ? Object.values(layerManifests) : [layerManifests[match[1]]];
      hits.push(...listed.flatMap((manifest) => rootSpecs(manifest?.specs ?? [])));
    }
    if (!hits.length) {
      if ([...reached].some((each) => new RegExp(`/tests/fixtures/|/src/(${layers}|styles)/`).test(each)))
        return "all";
      continue;
    }
    for (const spec of hits) affected.add(spec);
  }
  return [...affected].sort();
}

const smokeCases = [
  ["wave-1", "composer", "a double click on Send submits once, and focus stays in the editor", "shell"],
  ["wave-1", "conversation", "starts at the end and follows appended messages", "chat"],
  ["wave-1", "message", "writes its role and status", "all"],
  ["wave-2", "tool", "shows the input as partial while it streams, then as ready", "all"],
  ["wave-3", "confirmation", "Approve then Deny within one task calls the host once", "all"],
  ["wave-6", "ai-sdk-chat", "a sent prompt streams its answer as Markdown", "chat"],
];
export const SMOKE = smokeCases.map(([wave, name]) => `tests/browser/${wave}/${name}.spec.ts`);
const smokeRoots = ["parity.spec.ts", "hydration.spec.ts"].map((name) => `tests/browser/${name}`);
const smokeTitles = `(?:^| )(?:${smokeCases
  .map(([wave, name, title]) => `${wave}/${name}\\.spec\\.ts ${title}`)
  .join("|")})$`;
const smokePages = smokeCases
  .map(([, name, , variant]) => `${name} /?\\?c=${name}&case=${variant}`)
  .join("|");
const waveLayers = ["react", "react-strict", ...LAYERS.filter((layer) => layer !== "react")];
const rootLayers = Object.keys(manifests);
const waveSpec = /^tests\/browser\/wave-\d+\//;
export const MAX_TESTS = 300;
const TESTS_PER_SHARD = 150;
const MAX_JOBS = 10;

function waveJobs(layer, specs, of) {
  return Array.from({ length: of }, (_, index) => ({
    layer,
    layers: layer === "react-strict" ? "react" : layer,
    project: `wave-*-${layer}`,
    specs: specs.join(" "),
    shard: index + 1,
    of,
  }));
}

const rootJob = (layer, specs) => ({
  layer: `${layer}-root`,
  layers: layer,
  project: "root-*",
  specs: specs.join(" "),
  shard: 1,
  of: 1,
});

const smoke = (reason) => ({
  mode: "smoke",
  reason,
  jobs: [
    ...waveLayers.flatMap((layer) => waveJobs(layer, SMOKE, 1).map((job) => ({ ...job, grep: smokeTitles }))),
    ...rootLayers.map((layer) => ({
      ...rootJob(layer, smokeRoots),
      grep: `${layer}: (?:${smokePages})$`,
    })),
  ],
});

/** CI's browser matrix: shorter parity and hydration tests get their own jobs. */
export function ciPlan(affected, countTests) {
  if (affected === "all") return smoke("a change of unknown reach");
  if (!affected.length) return { mode: "none", jobs: [] };
  const counts = countTests(affected);
  const overBudget = waveLayers.find((layer) => counts[layer] > MAX_TESTS);
  if (overBudget) return smoke(`${overBudget} has ${counts[overBudget]} affected tests, over ${MAX_TESTS}`);
  const waves = affected.filter((spec) => waveSpec.test(spec));
  const roots = affected.filter((spec) => !waveSpec.test(spec));
  const jobs = [
    ...waveLayers.flatMap((layer) =>
      waveJobs(layer, waves, Math.ceil((counts[layer] ?? 0) / TESTS_PER_SHARD)),
    ),
    ...rootLayers.filter((layer) => counts[`${layer}-root`] > 0).map((layer) => rootJob(layer, roots)),
  ];
  if (jobs.length > MAX_JOBS) return smoke(`${jobs.length} affected jobs, over ${MAX_JOBS}`);
  return { mode: jobs.length ? "affected" : "none", jobs };
}

function countTests(specs) {
  const { suites } = JSON.parse(
    execFileSync(
      "npx",
      ["playwright", "test", "--list", "--reporter=json", "--pass-with-no-tests", ...specs],
      {
        cwd: root,
        encoding: "utf8",
        env: { ...process.env, KIND_LAYERS: LAYERS.join(",") },
        maxBuffer: 64 * 1024 * 1024,
      },
    ),
  );
  const counts = {};
  const projectGroups = new Map([
    ...waveLayers.map((layer) => [layer, layer]),
    ...rootLayers.map((layer) => [`root-${layer}`, `${layer}-root`]),
  ]);
  const visit = (suite) => {
    for (const spec of suite.specs ?? []) {
      for (const { projectName } of spec.tests) {
        const group = projectGroups.get(projectName.replace(/^wave-\d+-/, ""));
        if (!group) throw new Error(`No CI browser group for project "${projectName}"`);
        counts[group] = (counts[group] ?? 0) + 1;
      }
    }
    for (const child of suite.suites ?? []) visit(child);
  };
  for (const suite of suites) visit(suite);
  return counts;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const ci = args.includes("--ci");
  const range = args.filter((arg) => !arg.startsWith("--"));
  const changed = () =>
    execFileSync("git", ["diff", "--name-only", ...(range.length ? range : ["HEAD^1", "HEAD"])], {
      cwd: root,
      encoding: "utf8",
    })
      .split("\n")
      .filter(Boolean);
  if (!ci) {
    const specs = affectedSpecs(changed());
    console.log(specs === "all" ? "all" : specs.join(" "));
  } else {
    let affected;
    try {
      affected = args.includes("--smoke") ? "all" : affectedSpecs(changed());
    } catch (error) {
      console.error(`Can't read the diff, so the smoke set runs: ${error.message}`);
      affected = "all";
    }
    const plan = ciPlan(affected, countTests);
    console.error(`Browser plan: ${plan.mode}${plan.reason ? ` (${plan.reason})` : ""}`);
    if (affected !== "all" && plan.mode === "smoke") console.error(`Affected specs: ${affected.join(" ")}`);
    const output = `matrix=${JSON.stringify(plan.jobs)}`;
    console.log(output);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${output}\n`);
  }
}
