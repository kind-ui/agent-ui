#!/usr/bin/env node
// Installs every registry item into clean Vite consumers, then builds and renders them (spec §10 "Registry consumers").
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  closeSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import catalog from "../registry/catalog.mjs";
import { selectedLayers } from "../registry/layers/index.mjs";
import {
  installedFilePath,
  NAMESPACE,
  registryContent,
  SHADCN,
  targetOf,
  toRegistry,
  validateCatalog,
} from "./build-registry.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const registryDir = join(root, "artifacts/registry/r");
// Consumers that install and build at once: most of each one waits on npm or on one core.
const CONCURRENCY = 4;
const manifestFile = join(root, "artifacts/package/manifest.json");
const evidenceFile = join(root, "artifacts/registry/consumer-evidence.json");
// Set once the server listens on a free port.
let origin = "";
const pkg = JSON.parse(readFileSync(join(root, "packages/agent-ui/package.json"), "utf8"));
const workspace = {
  ...JSON.parse(readFileSync(join(root, "package.json"), "utf8")).devDependencies,
  next: JSON.parse(readFileSync(join(root, "apps/docs/package.json"), "utf8")).dependencies.next,
};

// `entry` is a file, or a folder of `main.<ext>` and `items/`, under `registry/consumers/`; `plugin` imports the
// framework's Vite plugin as `framework`. React's is also built by `next build` with Next's default Turbopack settings,
// which don't resolve `./name.js` to `name.tsx`, from the App Router pages in `registry/consumers/turbopack/`.
const vite = ["vite", "tailwindcss", "@tailwindcss/vite"];
const consumers = {
  react: {
    entry: "react.tsx",
    turbopack: true,
    devDependencies: [...vite, "react", "react-dom", "next", "typescript", "@types/react", "@types/node"],
  },
  web: { entry: "web.ts", devDependencies: [...vite, "typescript"] },
  vue: {
    entry: "vue",
    main: "main.ts",
    plugin: 'import framework from "@vitejs/plugin-vue";',
    devDependencies: [...vite, "vue", "@vitejs/plugin-vue"],
  },
  svelte: {
    entry: "svelte",
    main: "main.ts",
    plugin: 'import { svelte as framework } from "@sveltejs/vite-plugin-svelte";',
    devDependencies: [...vite, "svelte", "@sveltejs/vite-plugin-svelte"],
  },
  solid: {
    entry: "solid",
    main: "main.tsx",
    plugin: 'import framework from "@solidjs/vite-plugin";',
    jsx: { jsx: "preserve", jsxImportSource: "@solidjs/web" },
    devDependencies: [...vite, "solid-js", "@solidjs/web", "@solidjs/vite-plugin"],
  },
};
const visibleItems = (layer) =>
  catalog.items.filter((item) => item.layer === layer && !item.hidden).map((item) => item.name);

/** Problems in the built registry that the shadcn CLI would only meet at install time. */
export function checkRegistryIntegrity(dir) {
  const errors = validateCatalog(catalog, pkg);
  const served = new Set(readdirSync(dir).map((file) => file.replace(/\.json$/, "")));
  const index = JSON.parse(readFileSync(join(dir, "registry.json"), "utf8"));
  const byName = new Map(index.items.map((item) => [item.name, item]));
  for (const { name, files } of toRegistry(catalog).items) {
    const listed = byName.get(name);
    if (!listed) errors.push(`registry.json does not list ${name}`);
    if (!served.has(name)) {
      errors.push(`${name}.json was not built`);
      continue;
    }
    const item = JSON.parse(readFileSync(join(dir, `${name}.json`), "utf8"));
    if (
      listed &&
      JSON.stringify(listed.files) !== JSON.stringify(item.files.map(({ content, ...file }) => file))
    ) {
      errors.push(`${name}: file metadata differs from the registry index`);
    }
    if (
      item.files.length !== files.length ||
      files.some((file, i) => {
        const shipped = item.files[i];
        return (
          shipped.path !== installedFilePath(file) ||
          shipped.target !== file.target ||
          shipped.type !== file.type
        );
      })
    ) {
      errors.push(`${name}: file metadata differs from the catalog`);
    }
    if (Boolean(item.meta?.hidden) !== name.startsWith("internal-")) errors.push(`${name}: hidden is wrong`);
    for (const dependency of item.registryDependencies) {
      if (!served.has(dependency.slice(NAMESPACE.length + 1)))
        errors.push(`${name}: ${dependency} is not served`);
    }
    for (const file of item.files) if (!file.content) errors.push(`${name}: ${file.path} has no content`);
  }
  return errors;
}

// Async, so the server keeps answering while the command runs. `log` and `stdout` take file descriptors because the
// shadcn CLI exits before a pipe drains, cutting long output short.
function run(command, args, cwd, log, stdout = log) {
  writeSync(log, `$ ${command} ${args.join(" ")}\n`);
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: ["ignore", stdout, log] });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${command} ${args[0]} failed`))));
  });
}

/** Serves the registry, an npm registry for the packed `@kind-ui` scope, and each consumer's build. */
function serve(tarball) {
  const bytes = readFileSync(tarball);
  const { devDependencies, scripts, ...manifest } = pkg;
  const packument = () => ({
    name: pkg.name,
    "dist-tags": { latest: pkg.version },
    versions: {
      [pkg.version]: {
        ...manifest,
        dist: {
          tarball: `${origin}/npm/agent-ui.tgz`,
          integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}`,
          shasum: createHash("sha1").update(bytes).digest("hex"),
        },
      },
    },
  });
  const sites = {};
  const types = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
  };
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, origin).pathname);
    const [, area, ...rest] = path.split("/");
    let file;
    if (area === "npm") {
      if (rest[0] === "agent-ui.tgz") return response.end(bytes);
      if (rest.join("/") === pkg.name) return response.end(JSON.stringify(packument()));
    } else if (area === "r") file = join(registryDir, ...rest);
    else if (sites[area]) file = join(sites[area], ...(rest.join("/") ? rest : ["index.html"]));
    if (!file || rest.includes("..") || !existsSync(file)) {
      response.statusCode = 404;
      return response.end();
    }
    response.setHeader("content-type", types[extname(file)] ?? "application/octet-stream");
    response.end(readFileSync(file));
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      origin = `http://127.0.0.1:${server.address().port}`;
      resolve({ sites, close: () => server.close() });
    });
  });
}

async function install(layer, dir, log, path) {
  const { entry, main = entry, plugin, jsx = { jsx: "react-jsx" }, devDependencies } = consumers[layer];
  const json = (file, value) => writeFileSync(join(dir, file), `${JSON.stringify(value, null, 2)}\n`);
  json("package.json", {
    name: `consumer-${layer}`,
    private: true,
    type: "module",
    devDependencies: Object.fromEntries(devDependencies.map((name) => [name, workspace[name]])),
  });
  writeFileSync(join(dir, ".npmrc"), `${NAMESPACE}:registry=${origin}/npm/\n`);
  json("tsconfig.json", {
    compilerOptions: {
      module: "ESNext",
      moduleResolution: "Bundler",
      ...jsx,
      paths: { "@/*": ["./src/*"] },
    },
  });
  json("components.json", {
    $schema: "https://ui.shadcn.com/schema.json",
    style: "new-york",
    rsc: false,
    tsx: true,
    tailwind: { config: "", css: "src/index.css", baseColor: "neutral", cssVariables: true, prefix: "" },
    aliases: {
      components: "@/components",
      ui: "@/components/ui",
      lib: "@/lib",
      utils: "@/lib/utils",
      hooks: "@/hooks",
    },
    registries: { [NAMESPACE]: `${origin}/r/{name}.json` },
  });
  writeFileSync(
    join(dir, "vite.config.mjs"),
    `import tailwindcss from "@tailwindcss/vite";\n${plugin ? `${plugin}\n` : ""}export default { base: "./", plugins: [tailwindcss()${plugin ? ", framework()" : ""}] };\n`,
  );
  writeFileSync(
    join(dir, "index.html"),
    `<!doctype html>\n<html lang="en"><body><div id="root"></div><script type="module" src="/src/main${extname(main)}"></script></body></html>\n`,
  );
  writeFileSync(join(dir, "src/index.css"), '@import "tailwindcss";\n');
  cpSync(
    join(root, "registry/consumers", entry),
    main === entry ? join(dir, `src/main${extname(entry)}`) : join(dir, "src"),
    {
      recursive: true,
    },
  );
  if (path) {
    const src = join(dir, "src");
    const layerPrefix = layer === "react" ? "" : `${layer}/`;
    const prefix = `/${path.slice("src/".length)}/`;
    for (const file of readdirSync(src, { recursive: true, withFileTypes: true })) {
      if (!file.isFile() || !/\.tsx?$/.test(file.name)) continue;
      const source = join(file.parentPath, file.name);
      writeFileSync(source, readFileSync(source, "utf8").replaceAll(`/components/ui/${layerPrefix}`, prefix));
    }
  }

  await run("npm", ["install", "--no-audit", "--no-fund"], dir, log);
  const items = visibleItems(layer);
  await run(
    "npx",
    [
      "--yes",
      SHADCN,
      "add",
      ...items.map((name) => `${NAMESPACE}/${name}`),
      "--yes",
      ...(path ? ["--path", path] : []),
    ],
    dir,
    log,
  );
  return items;
}

async function checkInstalledTypes(dir, path, log) {
  writeFileSync(
    join(dir, "tsconfig.registry.json"),
    JSON.stringify({
      extends: "./tsconfig.json",
      compilerOptions: {
        noEmit: true,
        strict: true,
        exactOptionalPropertyTypes: true,
        skipLibCheck: true,
        target: "ES2022",
      },
      include: [`${path}/**/*`],
    }),
  );
  await run("npx", ["tsc", "-p", "tsconfig.registry.json"], dir, log);
}

function checkInstall(layer, dir, items) {
  const errors = [];
  const version = (name) => {
    const manifest = join(dir, "node_modules", name, "package.json");
    return existsSync(manifest) ? JSON.parse(readFileSync(manifest, "utf8")).version : "missing";
  };
  const pins = {
    [pkg.name]: pkg.version,
    "@ui-sdk/core": catalog.uiSdkVersion,
    [`@ui-sdk/${layer}`]: catalog.uiSdkVersion,
  };
  for (const [name, pin] of Object.entries(pins)) {
    if (version(name) !== pin) errors.push(`${layer}: installed ${name}@${version(name)}, pinned ${pin}`);
  }
  const lock = JSON.parse(readFileSync(join(dir, "package-lock.json"), "utf8"));
  if (!lock.packages[`node_modules/${pkg.name}`]?.resolved?.startsWith(`${origin}/npm/`)) {
    errors.push(`${layer}: ${pkg.name} was not installed from the packed tarball`);
  }
  if (!readFileSync(join(dir, "src/index.css"), "utf8").includes(`@import "${pkg.name}/styles.css"`)) {
    errors.push(`${layer}: src/index.css does not import ${pkg.name}/styles.css`);
  }
  const byName = new Map(catalog.items.map((item) => [`${NAMESPACE}/${item.name}`, item]));
  const copied = new Set(items.map((name) => byName.get(`${NAMESPACE}/${name}`)));
  for (const item of copied)
    for (const dependency of item.registryDependencies) copied.add(byName.get(dependency));
  for (const file of [...copied].flatMap((item) => item.files)) {
    const target = join(dir, "src/components/ui", targetOf(file).slice("@ui/".length));
    if (!existsSync(target)) errors.push(`${layer}: ${file} was not copied`);
    else if (readFileSync(target, "utf8") !== registryContent(file)) {
      errors.push(`${layer}: ${file} differs from what the registry ships`);
    }
  }
  return errors;
}

async function render(browser, layer, items) {
  const page = await browser.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  await page.goto(`${origin}/${layer}/`);
  await page.locator("[data-item]").first().waitFor();
  const itemSuffix = layer === "react" ? "" : `-${layer}`;
  const { tokens, utilities, rendered } = await page.evaluate(
    ({ names, itemSuffix }) => {
      const button = document.querySelector('[data-slot="toolbar-button"]');
      return {
        tokens: getComputedStyle(document.documentElement).getPropertyValue("--kind-color-fg").trim() !== "",
        utilities: button !== null && getComputedStyle(button).minWidth === "28px",
        rendered: Object.fromEntries(
          names.map((name) => {
            const section = document.querySelector(
              `[data-item="${name.slice(0, name.length - itemSuffix.length)}"]`,
            );
            return [name, Boolean(section?.querySelector("[data-slot]"))];
          }),
        ),
      };
    },
    { names: items, itemSuffix },
  );
  await page.close();
  if (!tokens) problems.push(`the theme tokens from ${pkg.name}/styles.css are missing`);
  // The internal Toolbar's button is the utility probe, so a layer is checked once it ships one.
  if (!utilities && catalog.items.some((item) => item.name === `internal-toolbar${itemSuffix}`))
    problems.push("Tailwind generated no utilities for the copied files");
  return { rendered, problems };
}

async function check() {
  if (!existsSync(manifestFile)) throw new Error("no packed tarball; run `npm run check:package` first");
  if (!existsSync(registryDir)) throw new Error("no registry build; run `npm run build:registry` first");
  const integrity = checkRegistryIntegrity(registryDir);
  if (integrity.length) throw new Error(`registry integrity:\n  ${integrity.join("\n  ")}`);

  const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  const sha256 = createHash("sha256")
    .update(readFileSync(join(root, manifest.tarball)))
    .digest("hex");
  if (sha256 !== manifest.sha256)
    throw new Error(`${manifest.tarball} changed since \`npm run check:package\``);
  // `KIND_LAYERS` picks the consumers; a layer whose manifest lists nothing yet has none.
  const layers = selectedLayers().filter((name) => visibleItems(name).length);
  if (!layers.length) {
    console.log("no selected layer has registry items; nothing to check");
    return;
  }
  const server = await serve(join(root, manifest.tarball));
  const compileOnly = process.argv.includes("--compile-only");
  let browser;
  const dirs = [];
  const evidence = { shadcn: SHADCN, tarball: manifest.tarball, sha256: manifest.sha256, consumers: {} };
  const logs = mkdtempSync(join(tmpdir(), "agent-ui-registry-logs-"));
  dirs.push(logs);
  const errors = [];
  // Each consumer writes to its own log, printed whole once it ends, so consumers run side by side unmixed.
  const consumer = (title, work) => async () => {
    const file = join(logs, `${title}.log`);
    const log = openSync(file, "w");
    const started = performance.now();
    let failure;
    try {
      await work(log);
    } catch (error) {
      failure = error;
    } finally {
      closeSync(log);
    }
    const seconds = Math.round((performance.now() - started) / 1000);
    const heading = `${title} (${failure ? "failed" : "ok"}, ${seconds} s)`;
    console.log(process.env.GITHUB_ACTIONS ? `::group::${heading}` : `--- ${heading}`);
    process.stdout.write(readFileSync(file));
    if (process.env.GITHUB_ACTIONS) console.log("::endgroup::");
    if (failure) errors.push(`${title}: ${failure.message}`);
  };
  const consumerDir = (prefix) => {
    // Outside the workspace, so nothing resolves from the repository's own node_modules.
    const dir = mkdtempSync(join(tmpdir(), prefix));
    dirs.push(dir);
    mkdirSync(join(dir, "src"));
    return dir;
  };
  try {
    // `npx --yes` installs shadcn into one shared folder, which consumers starting together would race to write.
    const warm = openSync(join(logs, "shadcn.log"), "w");
    await run("npx", ["--yes", SHADCN, "--version"], logs, warm);
    closeSync(warm);
    if (!compileOnly) browser = await chromium.launch();
    const custom = layers
      .filter((layer) => layer !== "svelte")
      .map((layer) =>
        consumer(`${layer} at a custom path`, async (log) => {
          const dir = consumerDir(`agent-ui-registry-custom-${layer}-`);
          const path = "src/chat-kit";
          await install(layer, dir, log, path);
          await run("npx", ["vite", "build"], dir, log);
          if (layer === "react" || layer === "web") await checkInstalledTypes(dir, path, log);
        }),
      );
    const results = {};
    const standard = layers.map((layer) =>
      consumer(layer, async (log) => {
        const dir = consumerDir(`agent-ui-registry-${layer}-`);
        const items = await install(layer, dir, log);
        errors.push(...checkInstall(layer, dir, items));
        const searchFile = join(dir, "search.json");
        const searchOutput = openSync(searchFile, "w");
        await run(
          "npx",
          ["--yes", SHADCN, "search", NAMESPACE, "--limit", String(catalog.items.length), "--json"],
          dir,
          log,
          searchOutput,
        );
        closeSync(searchOutput);
        const listed = JSON.parse(readFileSync(searchFile, "utf8")).items.map((item) => item.name);
        for (const name of items)
          if (!listed.includes(name)) errors.push(`${layer}: shadcn search does not list ${name}`);
        await run("npx", ["vite", "build"], dir, log);
        if (consumers[layer].turbopack) {
          cpSync(join(root, "registry/consumers/turbopack"), dir, { recursive: true });
          await run("npx", ["next", "build"], dir, log);
        }
        if (!browser) return;
        server.sites[layer] = join(dir, "dist");
        const { rendered, problems } = await render(browser, layer, items);
        errors.push(...problems.map((problem) => `${layer}: ${problem}`));
        for (const [name, ok] of Object.entries(rendered))
          if (!ok) errors.push(`${layer}: ${name} did not render`);
        results[layer] = {
          installed: Object.fromEntries(
            [pkg.name, "@ui-sdk/core", `@ui-sdk/${layer}`].map((name) => [
              name,
              JSON.parse(readFileSync(join(dir, "node_modules", name, "package.json"), "utf8")).version,
            ]),
          ),
          rendered: Object.keys(rendered).filter((name) => rendered[name]),
        };
      }),
    );
    // The longest consumers (React's Next build, then the full installs) start first.
    const queue = [...standard, ...custom];
    const next = async () => {
      for (let task = queue.shift(); task; task = queue.shift()) await task();
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, next));
    for (const layer of layers) if (results[layer]) evidence.consumers[layer] = results[layer];
    // Only a run over every layer writes the evidence, so a filtered run never replaces it with less.
    const complete = !compileOnly && !process.env.KIND_LAYERS?.trim();
    if (complete) writeFileSync(evidenceFile, `${JSON.stringify(evidence, null, 2)}\n`);
    if (errors.length) throw new Error(errors.join("\n  "));
    if (compileOnly) return;
    const counts = Object.entries(evidence.consumers).map(
      ([layer, { rendered }]) => `${rendered.length} ${layer}`,
    );
    const where = complete ? `; evidence in ${evidenceFile.slice(root.length + 1)}` : "";
    console.log(`rendered ${counts.join(" and ")} items${where}`);
  } finally {
    await browser?.close();
    server.close();
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  check().catch((error) => {
    console.error(`check-registry-consumers: ${error.message}`);
    process.exit(1);
  });
}
