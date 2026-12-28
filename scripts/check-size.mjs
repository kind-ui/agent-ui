#!/usr/bin/env node
// Fails when a public entry, bundled with its dependencies, minified and gzipped, grows past its limit in
// scripts/size-budgets, or when a single export of `./core` stops fitting its tree-shaking budget.
// With lazy budgets, the entry limit counts only eager chunks, and `total` counts all output chunks once.
import { readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "vite";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "packages/agent-ui/package.json"), "utf8"));

// A module that exists only in the build, so the entry resolves the package as an app beside it would.
const ENTRY = join(root, "size-entry.js");

// Client entries never bundle these; only the generative UI server subpath may (spec §2).
const SERVER_ONLY = /\/node_modules\/(zod|zod-to-json-schema|lit|lit-html|lit-element|@lit\/[^/]+)\//;
const SERVER_ENTRIES = new Set(["./adapters/ai-sdk/experimental/genui/server"]);
// The ACP entries may bundle zod, which their optional SDK validates messages with, but never Lit.
const ACP_ENTRIES = new Set(["./experimental/acp", "./experimental/acp/chat"]);

const gzipped = (chunks) =>
  chunks.reduce((total, chunk) => total + gzipSync(chunk.code ?? chunk.source).length, 0);

function readBudgets(dir, fields) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile() && file.name.endsWith(".json"))
    .map((file) => {
      const path = join(file.parentPath, file.name);
      const budget = JSON.parse(readFileSync(path, "utf8"));
      for (const field of Object.keys(budget))
        if (!fields.includes(field)) throw new Error(`${path}: unknown budget field ${field}`);
      for (const [name, limit] of [
        ["limit", budget.limit],
        ...(Object.hasOwn(budget, "total") ? [["total", budget.total]] : []),
        ...Object.entries(budget.lazy ?? {}),
        ...Object.entries(budget.coreLazy ?? {}),
      ]) {
        if (!Number.isSafeInteger(limit) || limit <= 0) throw new Error(`${path}: invalid limit for ${name}`);
      }
      return [relative(dir, path).slice(0, -5).split(sep).join("/"), budget];
    });
}

export function loadBudgets(dir) {
  const entries = Object.fromEntries(
    readBudgets(join(dir, "entries"), ["limit", "total", "lazy", "notes"]).map(([name, budget]) => [
      name === "index" ? "." : `./${name}`,
      budget,
    ]),
  );
  const imports = Object.fromEntries(
    readBudgets(join(dir, "core"), ["limit", "lazy", "coreDelta", "coreLazy", "notes"]),
  );
  const core = entries["./core"];
  if (!core?.total) throw new Error("entries/core.json must set both the eager and total baselines");
  core.lazy ??= {};
  // Standalone bundles duplicate dependencies; their sizes are not additive.
  // Only reviewed changes measured in the full ./core bundle adjust its baselines.
  for (const [name, budget] of Object.entries(imports)) {
    if (budget.coreDelta !== undefined) {
      const { eager = 0, total = 0, ...other } = budget.coreDelta;
      if (Object.keys(other).length || !Number.isSafeInteger(eager) || !Number.isSafeInteger(total))
        throw new Error(`${name}: coreDelta must contain eager and/or total byte adjustments`);
      if (typeof budget.notes !== "string" || !budget.notes.trim())
        throw new Error(`${name}: coreDelta requires notes`);
      core.limit += eager;
      core.total += total;
    }
    for (const [chunk, limit] of Object.entries(budget.coreLazy ?? {})) {
      if (Object.hasOwn(core.lazy, chunk))
        throw new Error(`${name}: duplicate ./core lazy budget for ${chunk}`);
      core.lazy[chunk] = limit;
    }
  }
  if (core.limit <= 0 || core.total < core.limit || !Number.isSafeInteger(core.total))
    throw new Error("Invalid derived ./core eager or total budget");
  return { entries, imports };
}

/**
 * Splits a build's output into what loads with the entry (its chunk and every chunk it imports statically) and
 * each dynamic chunk with the chunks only it brings, named by the module it loads (`regex` for `regex.js`).
 */
export function splitChunks(output) {
  const byName = new Map(output.map((chunk) => [chunk.fileName, chunk]));
  const closure = (chunk, seen = new Set()) => {
    if (seen.has(chunk)) return seen;
    seen.add(chunk);
    for (const name of chunk.imports ?? []) closure(byName.get(name), seen);
    return seen;
  };
  const nameOf = (chunk) => basename(chunk.facadeModuleId).replace(/\.[^.]+$/, "");
  const eager = new Set();
  for (const chunk of output) if (chunk.isEntry) closure(chunk, eager);
  const lazy = new Map();
  for (const chunk of output.filter((each) => each.isDynamicEntry && !eager.has(each)))
    lazy.set(
      nameOf(chunk),
      [...closure(chunk)].filter((each) => !eager.has(each)),
    );
  const assets = output.filter((chunk) => chunk.type === "asset");
  return { eager: [...eager, ...assets], lazy };
}

function checkSize(name, size, limit, report = console.log) {
  const passes = size <= limit;
  report(`${passes ? "ok" : "over"}: ${name} ${size} B gzip (limit ${limit} B)`);
  return passes;
}

export function checkEntryBudget(entry, output, { limit, lazy: limits = {}, total }, report = console.log) {
  const { eager, lazy } = Object.keys(limits).length
    ? splitChunks(output)
    : { eager: output, lazy: new Map() };
  const eagerSize = gzipped(eager);
  let passes = checkSize(entry, eagerSize, limit, report);
  for (const [name, chunks] of lazy) {
    const key = `${entry} ${name}`;
    const lazyLimit = Object.hasOwn(limits, name) ? limits[name] : undefined;
    if (lazyLimit === undefined) {
      report(`missing: ${key} has no lazy limit in scripts/size-budgets`);
      passes = false;
    } else passes = checkSize(key, gzipped(chunks), lazyLimit, report) && passes;
  }
  for (const name of Object.keys(limits).filter((name) => !lazy.has(name))) {
    report(`unused: ${entry} ${name} names no lazy chunk of ${entry}`);
    passes = false;
  }
  if (total !== undefined)
    passes =
      checkSize(`${entry} total`, eager === output ? eagerSize : gzipped(output), total, report) && passes;
  return passes;
}

/** Bundles `code` as an app's only module would be, and returns its chunks and the modules it holds. */
async function bundle(code) {
  const [output] = await build({
    configFile: false,
    logLevel: "silent",
    plugins: [
      {
        name: "size-entry",
        resolveId: (id) => (id === ENTRY ? id : null),
        load: (id) => (id === ENTRY ? code : null),
      },
    ],
    build: {
      write: false,
      minify: true,
      lib: { entry: ENTRY, formats: ["es"], fileName: "entry" },
      // shiki's `bundledLanguages` has a lazy chunk per grammar, about 12 MB of them; an app loads only what it shows.
      rollupOptions: { external: /^@shikijs\/langs\// },
    },
  });
  return { output: output.output, modules: output.output.flatMap((chunk) => chunk.moduleIds ?? []) };
}

async function main() {
  const { entries, imports } = loadBudgets(join(root, "scripts/size-budgets"));
  const exported = Object.keys(pkg.exports).filter((entry) => !entry.endsWith(".css"));
  let over = false;
  for (const entry of Object.keys(entries).filter((entry) => !exported.includes(entry))) {
    console.log(`unused: ${entry} has a budget but is not a package export`);
    over = true;
  }
  for (const entry of exported) {
    if (!entries[entry]) {
      console.log(`missing: ${entry} has no limit in scripts/size-budgets/entries`);
      over = true;
      continue;
    }
    const { output, modules } = await bundle(`export * from "${pkg.name + entry.slice(1)}";`);
    if (!checkEntryBudget(entry, output, entries[entry])) over = true;
    const serverOnly = SERVER_ENTRIES.has(entry)
      ? []
      : modules.filter((id) => SERVER_ONLY.test(id) && !(ACP_ENTRIES.has(entry) && id.includes("/zod/")));
    if (serverOnly.length) {
      over = true;
      console.log(`server-only: ${entry} bundles ${serverOnly[0]}`);
    }
    if (!ACP_ENTRIES.has(entry) && modules.some((id) => id.includes("/node_modules/@agentclientprotocol/"))) {
      over = true;
      console.log(`unexpected ACP SDK dependency: ${entry}`);
    }
  }
  for (const [name, budget] of Object.entries(imports)) {
    const { output } = await bundle(`export { ${name} } from "${pkg.name}/core";`);
    if (!checkEntryBudget(`./core ${name}`, output, budget)) over = true;
  }
  if (over) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
