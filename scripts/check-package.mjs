#!/usr/bin/env node
// Packs @kind-ui/agent-ui and checks the tarball the way a consumer gets it (spec §10 "Packed package").
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const packageDir = join(root, "packages/agent-ui");
const outDir = join(root, "artifacts/package");
const tsc = join(root, "node_modules/typescript/bin/tsc");

const FORBIDDEN_IMPORTS = ["react", "react-dom", "ai"];
const REQUIRED_FILES = ["dist/styles/agent-ui.css", "LICENSE", "THIRD_PARTY_NOTICES.md"];
// Entries that need optional peers, which a consumer installs only to use them. Every other entry is imported and
// type-checked where none of them is installed.
const PEER_ENTRIES = {
  "./experimental/acp": ["@agentclientprotocol/sdk"],
  "./experimental/acp/chat": ["@agentclientprotocol/sdk"],
  "./experimental/genui": ["@a2ui/web_core"],
  "./experimental/genui/surface": ["@a2ui/web_core"],
  "./adapters/ai-sdk/experimental/genui/server": ["@a2ui/agent", "@a2ui/web_core", "ai"],
};
const A2UI_ALLOWED = [
  ["core/genui/", /^@a2ui\/web_core\/(state|expressions)$/],
  ["adapters/ai-sdk/genui/", /^@a2ui\/agent$/],
];
// Generative UI is experimental: its modules ship only from `./experimental/` subpaths, which semver doesn't cover.
const GENUI_DIRS = ["core/genui/", "adapters/ai-sdk/genui/"];
const isExperimental = (entry) => entry.split("/").includes("experimental");

/** Packages from FORBIDDEN_IMPORTS that the given JavaScript files import, in the order found. */
export function findForbiddenImports(files) {
  const found = new Set();
  for (const file of files) {
    const { importedFiles } = ts.preProcessFile(readFileSync(file, "utf8"), true, true);
    for (const { fileName } of importedFiles) {
      const name = fileName.split("/")[0];
      if (FORBIDDEN_IMPORTS.includes(name)) found.add(name);
    }
  }
  return [...found];
}

/** `file: specifier` for each `@a2ui/*` import in `dist` (JavaScript or declarations) outside generative UI's subpaths. */
export function findA2uiImports(dist, files) {
  const found = [];
  for (const file of files) {
    const path = relative(dist, file).split(sep).join("/");
    const allowed = A2UI_ALLOWED.find(([folder]) => path.startsWith(folder))?.[1];
    const { importedFiles } = ts.preProcessFile(readFileSync(file, "utf8"), true, true);
    for (const { fileName } of importedFiles) {
      if (fileName.startsWith("@a2ui/") && !allowed?.test(fileName)) found.push(`${path}: ${fileName}`);
    }
  }
  return found;
}

/** `entry: file` for each generative UI module a stable entry is or reaches, in its JavaScript or declarations. */
export function findGenuiInStableEntries(dist, exports) {
  const found = [];
  const genui = (path) => GENUI_DIRS.some((dir) => path.startsWith(dir));
  for (const [entry, target] of Object.entries(exports)) {
    if (typeof target !== "object" || isExperimental(entry)) continue;
    const seen = new Set();
    const queue = [target.default, target.types].map((file) => join(dist, relative("./dist", file)));
    while (queue.length) {
      const file = queue.pop();
      if (seen.has(file) || !existsSync(file)) continue;
      seen.add(file);
      const path = relative(dist, file).split(sep).join("/");
      if (genui(path)) {
        found.push(`${entry}: ${path}`);
        continue;
      }
      const { importedFiles } = ts.preProcessFile(readFileSync(file, "utf8"), true, true);
      for (const { fileName } of importedFiles) {
        if (!fileName.startsWith(".")) continue;
        const next = join(dirname(file), fileName);
        queue.push(file.endsWith(".d.ts") ? next.replace(/\.js$/, ".d.ts") : next);
      }
    }
  }
  return found;
}

function run(command, args, cwd = root, name = `${command} ${args[0]}`) {
  console.log(`$ ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, { cwd, stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" });
  if (result.status !== 0) {
    process.stdout.write(result.stdout ?? "");
    throw new Error(`${name} failed${result.error ? `: ${result.error.message}` : ""}`);
  }
  return result.stdout;
}

const compilerOptions = {
  target: "ES2022",
  lib: ["ES2022", "DOM", "DOM.Iterable"],
  strict: true,
  noUncheckedIndexedAccess: true,
  exactOptionalPropertyTypes: true,
  verbatimModuleSyntax: true,
  isolatedModules: true,
  noEmit: true,
  types: [],
  skipLibCheck: false,
};

function typecheck(consumer, name, options, files) {
  const config = join(consumer, `tsconfig.${name}.json`);
  writeFileSync(config, JSON.stringify({ compilerOptions: { ...compilerOptions, ...options }, files }));
  run("node", [tsc, "-p", config], consumer, `tsc ${name}`);
}

function check() {
  const pkg = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8"));
  const specifier = (entry) => pkg.name + entry.slice(1);
  const exported = Object.keys(pkg.exports).filter((entry) => !entry.endsWith(".css"));
  const entries = exported.filter((entry) => !PEER_ENTRIES[entry]).map(specifier);
  const peerEntries = exported.filter((entry) => PEER_ENTRIES[entry]).map(specifier);
  const peers = [...new Set(exported.flatMap((entry) => PEER_ENTRIES[entry] ?? []))];

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const [packed] = JSON.parse(run("npm", ["pack", "--json", "--pack-destination", outDir], packageDir));
  const tarball = join(outDir, packed.filename);
  const files = packed.files.map((file) => file.path);
  const missing = REQUIRED_FILES.filter((file) => !files.includes(file));
  if (missing.length) throw new Error(`tarball is missing ${missing.join(", ")}`);
  const sources = files.filter((file) => file.startsWith("src/"));
  if (sources.length) throw new Error(`tarball ships sources: ${sources.join(", ")}`);
  // CI's Registry job needs only the tarball, and runs beside the job that checks it.
  if (process.argv.includes("--pack-only")) return writeManifest(pkg, packed, tarball);

  run("npx", ["publint", "run", tarball, "--strict"]);
  // ESM only, and the stylesheet has no types to resolve.
  run("npx", ["attw", tarball, "--profile", "esm-only", "--exclude-entrypoints", "./styles.css"]);

  const consumer = mkdtempSync(join(tmpdir(), "agent-ui-packed-"));
  try {
    writeFileSync(
      join(consumer, "package.json"),
      JSON.stringify({ name: "consumer", private: true, type: "module" }),
    );
    run("npm", ["install", tarball, "--no-audit", "--no-fund", "--no-package-lock"], consumer);
    if (existsSync(join(consumer, "node_modules/ai"))) throw new Error("installing the package installed ai");
    if (existsSync(join(consumer, "node_modules/@a2ui")))
      throw new Error("installing the package installed @a2ui/*");

    const installed = join(consumer, "node_modules", pkg.name);
    const dist = join(installed, "dist");
    const scripts = readdirSync(dist, { recursive: true })
      .filter((file) => file.endsWith(".js"))
      .map((file) => join(dist, file));
    // The generative UI server subpath imports `ai`, its optional peer, at runtime; nothing else may.
    const server = (file) => relative(dist, file).split(sep).join("/").startsWith("adapters/ai-sdk/genui/");
    const forbidden = [
      ...findForbiddenImports(scripts.filter((file) => !server(file))),
      ...findForbiddenImports(scripts.filter(server)).filter((name) => name !== "ai"),
    ];
    if (forbidden.length) throw new Error(`dist imports ${forbidden.join(", ")} at runtime`);
    const a2ui = findA2uiImports(
      dist,
      readdirSync(dist, { recursive: true })
        .filter((file) => file.endsWith(".js") || file.endsWith(".d.ts"))
        .map((file) => join(dist, file)),
    );
    if (a2ui.length) throw new Error(`dist names @a2ui/* outside generative UI: ${a2ui.join(", ")}`);
    const leaks = findGenuiInStableEntries(dist, pkg.exports);
    if (leaks.length) throw new Error(`stable entries reach generative UI: ${leaks.join(", ")}`);

    writeFileSync(
      join(consumer, "import.mjs"),
      `${entries.map((entry) => `await import(${JSON.stringify(entry)});`).join("\n")}
import { existsSync } from "node:fs";
if (!existsSync(new URL(import.meta.resolve("${pkg.name}/styles.css")))) throw new Error("styles.css does not resolve");
`,
    );
    run("node", ["import.mjs"], consumer);

    cpSync(join(root, "tests/types/nodenext/types.ts"), join(consumer, "types.ts"));
    cpSync(join(root, "tests/types/no-ai/index.ts"), join(consumer, "no-ai.ts"));
    writeFileSync(
      join(consumer, "entries.ts"),
      entries.map((entry, index) => `export * as entry${index} from ${JSON.stringify(entry)};`).join("\n"),
    );
    for (const [name, resolution] of [
      ["nodenext", { module: "NodeNext", moduleResolution: "NodeNext" }],
      ["bundler", { module: "ESNext", moduleResolution: "Bundler" }],
    ]) {
      typecheck(consumer, name, resolution, ["types.ts", "no-ai.ts"]);
      // `@ui-sdk/core`'s declarations fail under exactOptionalPropertyTypes.
      typecheck(consumer, `${name}-entries`, { ...resolution, exactOptionalPropertyTypes: false }, [
        "entries.ts",
      ]);
    }

    run(
      "npm",
      [
        "install",
        ...peers.map((name) => `${name}@${pkg.peerDependencies[name]}`),
        "--no-audit",
        "--no-fund",
        "--no-package-lock",
      ],
      consumer,
    );
    // `@a2ui/agent` asks for `@a2ui/web_core` ^0.18.0, which must resolve to the exact pin, not a copy of its own.
    if (existsSync(join(consumer, "node_modules/@a2ui/agent/node_modules/@a2ui/web_core")))
      throw new Error("@a2ui/agent installed its own @a2ui/web_core");
    const webCore = JSON.parse(
      readFileSync(join(consumer, "node_modules/@a2ui/web_core/package.json"), "utf8"),
    );
    if (webCore.version !== pkg.peerDependencies["@a2ui/web_core"])
      throw new Error(`@a2ui/web_core resolved to ${webCore.version}`);
    writeFileSync(
      join(consumer, "peer-import.mjs"),
      `${peerEntries.map((entry) => `await import(${JSON.stringify(entry)});`).join("\n")}
const { genui } = await import("${pkg.name}/adapters/ai-sdk/experimental/genui/server");
if (!genui().prompt.includes("Facts(")) throw new Error("the server prompt has no Kind catalog");
`,
    );
    run("node", ["peer-import.mjs"], consumer);
    writeFileSync(
      join(consumer, "peer-entries.ts"),
      peerEntries
        .map((entry, index) => `export * as entry${index} from ${JSON.stringify(entry)};`)
        .join("\n"),
    );
    for (const [name, resolution] of [
      ["nodenext", { module: "NodeNext", moduleResolution: "NodeNext" }],
      ["bundler", { module: "ESNext", moduleResolution: "Bundler" }],
    ]) {
      typecheck(consumer, `${name}-peer-entries`, { ...resolution, exactOptionalPropertyTypes: false }, [
        "peer-entries.ts",
      ]);
    }

    run(
      "npm",
      ["install", `ai@${pkg.devDependencies.ai}`, "--no-audit", "--no-fund", "--no-package-lock"],
      consumer,
    );
    cpSync(join(root, "tests/types/with-ai/adapter.ts"), join(consumer, "adapter.ts"));
    // `ai`'s own declarations fail under exactOptionalPropertyTypes.
    const withAi = { module: "NodeNext", moduleResolution: "NodeNext", skipLibCheck: true };
    typecheck(consumer, "with-ai", withAi, ["adapter.ts"]);
    // Hosts may stay on the oldest `ai` the peer range takes, which lacks newer parts like `steering-message`.
    const floor = /^>=\s*(\S+)/.exec(pkg.peerDependencies.ai)?.[1];
    if (!floor) throw new Error(`no floor in the ai peer range ${pkg.peerDependencies.ai}`);
    run("npm", ["install", `ai@${floor}`, "--no-audit", "--no-fund", "--no-package-lock"], consumer);
    typecheck(consumer, "with-ai-floor", withAi, ["adapter.ts"]);
    // The peer range takes any 7.x, so the newest one must compile too: a renamed field fails here first.
    run("npm", ["install", "ai@7", "--no-audit", "--no-fund", "--no-package-lock"], consumer);
    const latest = JSON.parse(readFileSync(join(consumer, "node_modules/ai/package.json"), "utf8")).version;
    console.log(`with-ai-latest: ai@${latest}`);
    typecheck(consumer, "with-ai-latest", withAi, ["adapter.ts"]);
  } finally {
    rmSync(consumer, { recursive: true, force: true });
  }

  writeManifest(pkg, packed, tarball);
}

function writeManifest(pkg, packed, tarball) {
  const sha256 = createHash("sha256").update(readFileSync(tarball)).digest("hex");
  const manifest = { tarball: join("artifacts/package", packed.filename), sha256, version: pkg.version };
  writeFileSync(join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`packed ${manifest.tarball} (${sha256})`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    check();
  } catch (error) {
    console.error(`check-package: ${error.message}`);
    process.exit(1);
  }
}
