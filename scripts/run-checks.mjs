#!/usr/bin/env node
// Ordered check runner for the root scripts (spec §2 "Root scripts").
import { spawn, spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const stages = {
  "lint:biome": ["npx", "biome", "check", "."],
  "lint:guard": ["node", "scripts/check-ui-sdk-usage.mjs"],
  "lint:react-compiler": ["node", "scripts/check-react-compiler.mjs"],
  build: ["npm", "run", "build", "-w", "@kind-ui/agent-ui"],
  "typecheck:extra": ["npx", "tsc", "-p", "tsconfig.checks.json"],
  "typecheck:renderers": ["npx", "tsc", "-p", "tsconfig.renderers.json"],
  "typecheck:vue": ["npx", "vue-tsc", "-p", "tsconfig.vue.json"],
  "typecheck:svelte": ["npx", "svelte-check", "--tsconfig", "tsconfig.svelte.json", "--fail-on-warnings"],
  "typecheck:solid": ["npx", "tsc", "-p", "tsconfig.solid.json"],
  "typecheck:types": ["npx", "tsc", "-p", "tests/types/nodenext/tsconfig.json"],
  "typecheck:bundler": ["npx", "tsc", "-p", "tests/types/bundler/tsconfig.json"],
  "typecheck:with-ai": ["npx", "tsc", "-p", "tests/types/with-ai/tsconfig.json"],
  "typecheck:harness": ["npx", "tsc", "-p", "tests/types/harness/tsconfig.json"],
  "typecheck:no-ai": ["npx", "tsc", "-p", "tests/types/no-ai/tsconfig.json"],
  "test:scripts": ["node", "--test", "scripts/tests/*.test.mjs"],
  "test:unit:run": ["node", "--test", "packages/agent-ui/tests/core/*.test.mjs"],
  "test:browser": ["node", "scripts/test-browser.mjs"],
  "check:package": ["node", "scripts/check-package.mjs"],
  "check:size:run": ["node", "scripts/check-size.mjs"],
  "build:registry": ["node", "scripts/build-registry.mjs"],
  "check:registry-consumers": ["node", "scripts/check-registry-consumers.mjs"],
  "dev:docs:run": ["npm", "run", "dev", "-w", "apps/docs"],
  "build:docs:run": ["npm", "run", "build", "-w", "apps/docs"],
  "check:docs": ["node", "scripts/check-docs.mjs"],
};

const groups = {
  lint: ["lint:biome", "lint:guard", "lint:react-compiler"],
  typecheck: [
    "build",
    "typecheck:extra",
    "typecheck:renderers",
    "typecheck:vue",
    "typecheck:svelte",
    "typecheck:solid",
    "typecheck:types",
    "typecheck:bundler",
    "typecheck:with-ai",
    "typecheck:harness",
    "typecheck:no-ai",
  ],
  // Unit tests import the package by name, which resolves to the built dist.
  "test:unit": ["build", "test:unit:run"],
  "check:size": ["build", "check:size:run"],
  // The docs render the registry's source files, which import the package's built core.
  "dev:docs": ["build", "dev:docs:run"],
  "build:docs": ["build", "build:docs:run"],
  "check:fast": ["lint", "typecheck", "test:scripts", "test:unit"],
  "check:packed": ["check:package", "check:size", "build:registry", "check:registry-consumers"],
  check: ["check:fast", "check:packed", "build:docs:run", "check:docs", "test:browser"],
};

function expandStages(name) {
  if (groups[name]) return groups[name].flatMap(expandStages);
  if (!stages[name]) throw new Error(`unknown stage: ${name}`);
  return [name];
}

export function expand(name) {
  const plan = expandStages(name);
  const firstBuild = plan.indexOf("build");
  return plan.filter((stage, index) => stage !== "build" || index === firstBuild);
}

// Typechecks only read the build, so with `jobs` above 1 a run of them goes as one batch.
export function batches(plan, jobs = 1) {
  const result = [];
  for (const name of plan) {
    const last = result.at(-1);
    if (jobs > 1 && name.startsWith("typecheck:") && last?.[0].startsWith("typecheck:")) last.push(name);
    else result.push([name]);
  }
  return result;
}

// Runs a batch `jobs` at a time, each stage's output printed as one block when it ends; resolves to the failures.
async function runBatch(names, argsOf, jobs) {
  const dir = mkdtempSync(join(tmpdir(), "run-checks-"));
  const failed = [];
  let next = 0;
  const worker = async () => {
    while (next < names.length) {
      const name = names[next++];
      const [command, ...args] = stages[name];
      const file = join(dir, `${name.replaceAll(":", "-")}.log`);
      const log = openSync(file, "w");
      const code = await new Promise((resolve) => {
        const child = spawn(command, argsOf(name, args), { cwd: root, stdio: ["ignore", log, log] });
        child.on("error", (error) => resolve(`${error.message}`));
        child.on("exit", (status) => resolve(status));
      });
      closeSync(log);
      console.log(`> ${name}\n${readFileSync(file, "utf8")}`);
      if (code !== 0) failed.push(`${name}: ${typeof code === "string" ? code : `exit ${code}`}`);
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(jobs, names.length) }, worker));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return failed;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [target, ...extra] = process.argv.slice(2);
  if (!target) {
    console.error(`usage: run-checks.mjs <${[...Object.keys(groups), ...Object.keys(stages)].join("|")}>`);
    process.exit(2);
  }
  const plan = expand(target);
  const argsOf = (name, args) => (name === plan.at(-1) ? [...args, ...extra] : args);
  // CI sets `KIND_CHECK_JOBS`; the default runs every stage in order, as the pre-push hook needs on a busy machine.
  const jobs = Number(process.env.KIND_CHECK_JOBS) || 1;
  for (const batch of batches(plan, jobs)) {
    if (batch.length > 1) {
      const failed = await runBatch(batch, argsOf, jobs);
      if (failed.length) {
        console.error(`failed: ${failed.join(", ")}`);
        process.exit(1);
      }
      continue;
    }
    const [name] = batch;
    const [command, ...args] = stages[name];
    console.log(`> ${name}`);
    const result = spawnSync(command, argsOf(name, args), { cwd: root, stdio: "inherit" });
    if (result.error) console.error(`${name}: ${result.error.message}`);
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}
