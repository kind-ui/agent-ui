#!/usr/bin/env node
// Fails when a public entry, bundled with its dependencies, minified and gzipped, grows past its limit in
// size-budget.json, or when an app importing one export of `./core` (`imports`) does: those prove the entry
// tree-shakes, so one component doesn't bring in every other, or when a client entry bundles zod or Lit. An entry
// with a `lazy` budget for one of its dynamic chunks (`"./experimental/genui regex"`) counts only what loads with
// it, and each such chunk, with what it alone brings, against its own; any other entry counts every chunk.
// An entry with a `total` budget also counts every output chunk once. Reads the built dist.
import { readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "vite";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const budget = JSON.parse(readFileSync(join(root, "size-budget.json"), "utf8"));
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

export function checkEntryBudget(entry, output, budget, report = console.log, limit = budget[entry]) {
  const lazyBudgets = Object.keys(budget.lazy ?? {}).filter(
    (name) => name.startsWith(`${entry} `) && !name.slice(entry.length + 1).includes(" "),
  );
  const { eager, lazy } = lazyBudgets.length ? splitChunks(output) : { eager: output, lazy: new Map() };
  const eagerSize = gzipped(eager);
  let passes = checkSize(entry, eagerSize, limit, report);
  for (const [name, chunks] of lazy) {
    const key = `${entry} ${name}`;
    const lazyLimit = budget.lazy[key];
    if (lazyLimit === undefined) {
      report(`missing: ${key} has no limit in size-budget.json's lazy`);
      passes = false;
    } else passes = checkSize(key, gzipped(chunks), lazyLimit, report) && passes;
  }
  for (const key of lazyBudgets.filter((key) => !lazy.has(key.slice(entry.length + 1)))) {
    report(`unused: ${key} names no lazy chunk of ${entry}`);
    passes = false;
  }
  const totalLimit = budget.total?.[entry];
  if (totalLimit !== undefined)
    passes =
      checkSize(`${entry} total`, eager === output ? eagerSize : gzipped(output), totalLimit, report) &&
      passes;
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
  let over = false;
  for (const entry of Object.keys(pkg.exports).filter((entry) => !entry.endsWith(".css"))) {
    const limit = budget[entry];
    if (limit === undefined) {
      console.log(`missing: ${entry} has no limit in size-budget.json`);
      over = true;
      continue;
    }
    const { output, modules } = await bundle(`export * from "${pkg.name + entry.slice(1)}";`);
    if (!checkEntryBudget(entry, output, budget)) over = true;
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
  for (const [name, limit] of Object.entries(budget.imports)) {
    const { output } = await bundle(`export { ${name} } from "${pkg.name}/core";`);
    if (!checkEntryBudget(`./core ${name}`, output, budget, console.log, limit)) over = true;
  }
  if (over) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
