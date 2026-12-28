#!/usr/bin/env node
// Ordered check runner for the root scripts (spec §2 "Root scripts").
import { spawn, spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const stages = {
  "lint:biome": ["npx", "biome", "check", "."],
  "lint:guard": ["node", "scripts/check-ui-sdk-usage.mjs"],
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
  "test:browser": ["npx", "playwright", "test"],
  "check:package": ["node", "scripts/check-package.mjs"],
  "check:size:run": ["node", "scripts/check-size.mjs"],
  "build:registry": ["node", "scripts/build-registry.mjs"],
  "check:registry-consumers": ["node", "scripts/check-registry-consumers.mjs"],
  "dev:docs:run": ["npm", "run", "dev", "-w", "apps/docs"],
  "build:docs:run": ["npm", "run", "build", "-w", "apps/docs"],
  "check:docs": ["node", "scripts/check-docs.mjs"],
};

const groups = {
  lint: ["lint:biome", "lint:guard"],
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

// Stages that only read the checkout and the built dist, so `KIND_CHECKS_JOBS` may run them side by side.
const readOnly = new Set([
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
  "test:scripts",
  "test:unit:run",
]);

export function expand(name) {
  if (groups[name]) return groups[name].flatMap(expand);
  if (!stages[name]) throw new Error(`unknown stage: ${name}`);
  return [name];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [target, ...extra] = process.argv.slice(2);
  if (!target) {
    console.error(`usage: run-checks.mjs <${[...Object.keys(groups), ...Object.keys(stages)].join("|")}>`);
    process.exit(2);
  }
  const plan = expand(target);
  const jobs = Number(process.env.KIND_CHECKS_JOBS) || 1;
  const argsOf = (name) => {
    const [command, ...args] = stages[name];
    return [command, name === plan.at(-1) ? [...args, ...extra] : args];
  };
  if (jobs > 1) {
    await runBatches(batches(plan), jobs, argsOf);
  } else {
    for (const name of plan) {
      const [command, args] = argsOf(name);
      console.log(`> ${name}`);
      const result = spawnSync(command, args, { cwd: root, stdio: "inherit" });
      if (result.error) console.error(`${name}: ${result.error.message}`);
      if (result.status !== 0) process.exit(result.status ?? 1);
    }
  }
}

/** Runs each stage once, in order, with consecutive read-only stages grouped to run together. */
export function batches(plan) {
  const result = [];
  for (const name of new Set(plan)) {
    const last = result.at(-1);
    if (readOnly.has(name) && last?.every((stage) => readOnly.has(stage))) last.push(name);
    else result.push([name]);
  }
  return result;
}

async function runBatches(list, jobs, argsOf) {
  const logs = mkdtempSync(join(tmpdir(), "run-checks-"));
  const failed = [];
  try {
    for (const batch of list) {
      const queue = [...batch];
      const next = async () => {
        for (let name = queue.shift(); name; name = queue.shift()) {
          const [command, args] = argsOf(name);
          const file = join(logs, name.replaceAll(":", "-"));
          const log = openSync(file, "w");
          const started = performance.now();
          const status = await new Promise((resolve) => {
            const child = spawn(command, args, { cwd: root, stdio: ["ignore", log, log] });
            child.on("error", (error) => {
              writeSync(log, `${name}: ${error.message}\n`);
              resolve(1);
            });
            child.on("exit", (code) => resolve(code ?? 1));
          });
          closeSync(log);
          const heading = `${name} (${status ? "failed" : "ok"}, ${Math.round((performance.now() - started) / 1000)} s)`;
          console.log(process.env.GITHUB_ACTIONS ? `::group::${heading}` : `> ${heading}`);
          process.stdout.write(readFileSync(file));
          if (process.env.GITHUB_ACTIONS) console.log("::endgroup::");
          if (status) failed.push(name);
        }
      };
      await Promise.all(Array.from({ length: Math.min(jobs, batch.length) }, next));
      if (failed.length) break;
    }
  } finally {
    rmSync(logs, { recursive: true, force: true });
  }
  if (failed.length) {
    console.error(`failed: ${failed.join(", ")}`);
    process.exit(1);
  }
}
