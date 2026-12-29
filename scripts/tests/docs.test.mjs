import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import catalog, { components as catalogComponents } from "../../registry/catalog.mjs";
import { manifests } from "../../registry/layers/index.mjs";

const docs = new URL("../../apps/docs/", import.meta.url);
const content = new URL("content/docs/", docs);
const examples = new URL("examples/", docs);
// A binding such as `ai-sdk-chat` has a guide, not a component page.
const components = catalog.items
  .filter((item) => item.layer === "react" && !item.hidden && !catalogComponents[item.name]?.guide)
  .map((item) => item.name);
const READY_MADE = ["toaster"];
// Components built on an experimental subpath have their pages in the Experimental group.
const experimental = components.filter((name) =>
  readFileSync(new URL(`../../packages/agent-ui/src/react/${name}.tsx`, import.meta.url), "utf8").includes(
    "@kind-ui/agent-ui/experimental/",
  ),
);
const metaPages = (dir) => JSON.parse(readFileSync(new URL(`${dir}/meta.json`, content), "utf8")).pages;
const componentPaths = metaPages("components").flatMap((group) =>
  metaPages(`components/${group}`).map((name) => [name, `components/${group}/${name}`]),
);
const componentPath = new Map(componentPaths);
const pagePath = (name) => (experimental.includes(name) ? `experimental/${name}` : componentPath.get(name));
const page = (name) => readFileSync(new URL(`${pagePath(name)}.mdx`, content), "utf8");

for (const name of components) {
  test(`${name} has a component page with every section`, () => {
    const source = page(name);
    assert.match(source, /^---\ntitle: .+\ndescription: .+\n(?:added: \d+\.\d+\.\d+\n)?---\n/);
    assert.match(source, /<Example caption=".+">/);
    assert.ok(source.includes(`<ExampleCode example="${name}/basic" />`));
    assert.ok(source.includes(`\n## Installation\n\n<Install name="${name}" />\n`));
    assert.ok(source.includes("\n## Usage\n"));
    assert.ok(source.includes("\n## API Reference\n\n<auto-type-table "));
    // A wrapper of a ready-made UI SDK component has no primitive whose props each framework spells.
    const names = READY_MADE.includes(name) ? "\n" : `\n<FrameworkNames name="${name}" />\n\n`;
    assert.ok(source.includes(`${names}### Agent\n`));
    assert.match(
      source,
      /\n<Caption>\n {2}Runs in React, Vue, Svelte, Solid and Web Components\. .+\n<\/Caption>\n$/,
    );
  });
}

const frameworkFiles = { vue: "basic.vue", svelte: "basic.svelte", solid: "basic.solid.tsx" };

for (const name of components) {
  test(`${name} shows four framework tabs and five install tabs`, () => {
    assert.ok(existsSync(new URL(`${name}/basic.tsx`, examples)), `${name}/basic.tsx`);
    for (const [layer, file] of Object.entries(frameworkFiles)) {
      assert.ok(existsSync(new URL(`${name}/${file}`, examples)), `${name}/${file}`);
      assert.ok(manifests[layer].components.includes(name), `registry/layers/${layer}.mjs lists ${name}`);
    }
  });
}

test("a layer that ships a component has its example", () => {
  for (const [layer, file] of Object.entries(frameworkFiles)) {
    for (const name of manifests[layer].components.filter((each) => !catalogComponents[each]?.guide)) {
      assert.ok(existsSync(new URL(`${name}/${file}`, examples)), `${name}/${file}`);
    }
  }
});

test("the docs index names the five layers and their registry suffixes", () => {
  const index = readFileSync(new URL("index.mdx", content), "utf8");
  const [, description] = index.match(/^---\ntitle: .+\ndescription: (.+)\n/) ?? [];
  for (const layer of ["React", "Web Components", "Vue", "Svelte", "Solid"]) {
    assert.ok(description?.includes(layer), `the index description doesn't name ${layer}`);
  }
  for (const suffix of ["-web", "-vue", "-svelte", "-solid"]) {
    assert.ok(index.includes(`<name>${suffix}`), `the index doesn't name <name>${suffix}`);
  }
});

test("the Agents page creates the bridge from each layer's agent entry", () => {
  const root = JSON.parse(readFileSync(new URL("meta.json", content), "utf8"));
  assert.ok(root.pages.includes("agents"), "meta.json doesn't list agents");
  const source = readFileSync(new URL("agents.mdx", content), "utf8");
  for (const layer of ["react", "web", "vue", "svelte", "solid"]) {
    assert.ok(
      source.includes(`import { createAgent } from "@ui-sdk/${layer}/agent";`),
      `agents.mdx doesn't import @ui-sdk/${layer}/agent`,
    );
  }
});

test("the sidebar lists every component page, experimental ones in their own group", () => {
  assert.deepEqual(
    componentPaths.map(([name]) => name).sort(),
    components.filter((name) => !experimental.includes(name)).sort(),
  );
  assert.deepEqual(metaPages("experimental").sort(), [...experimental].sort());
  const root = metaPages(".");
  assert.ok(root.includes("components"), "meta.json doesn't list the Components folder");
  assert.ok(root.includes("...experimental"), "meta.json doesn't list the Experimental group");
});

for (const name of experimental) {
  test(`${name}'s page opens with the experimental notice`, () =>
    assert.match(page(name), /\n<Callout type="warn" title="Experimental">\n/));
}

const indexed = {
  "composer control": [
    "picker",
    "add-menu",
    "settings-menu",
    "approval-mode",
    "model-control",
    "context-bar",
    "dictation",
  ],
  "thread and shell": [
    "thread-list",
    "thread-search",
    "sidebar",
    "day-separator",
    "connection-status",
    "share-dialog",
    "conversation-search",
  ],
};

for (const [group, names] of Object.entries(indexed)) {
  test(`the docs index links every ${group} page`, () => {
    const index = readFileSync(new URL("index.mdx", content), "utf8");
    for (const name of names) {
      const path = componentPath.get(name);
      assert.ok(path, `${name} is missing from the Components sidebar`);
      assert.ok(index.includes(`](./${path}.mdx)`), `index.mdx doesn't link ${path}.mdx`);
    }
  });
}

test("the Sidebar page leads with the full chat shell", () => {
  const source = page("sidebar");
  assert.equal(source.match(/<ExampleCode example="([^"]+)" \/>/)?.[1], "sidebar/shell");
});

const showcases = {
  "agent-activity": "AgentActivityShowcase",
  "human-input": "HumanInputShowcase",
  "developer-output": "DeveloperOutputShowcase",
};

test("the sidebar has a Showcase section with one live example per page", () => {
  const root = JSON.parse(readFileSync(new URL("meta.json", content), "utf8"));
  const at = root.pages.indexOf("---Showcase---");
  assert.deepEqual(root.pages.slice(at, at + 2), ["---Showcase---", "...showcase"]);
  const meta = JSON.parse(readFileSync(new URL("showcase/meta.json", content), "utf8"));
  assert.deepEqual(meta.pages, Object.keys(showcases));
  for (const [name, component] of Object.entries(showcases)) {
    const source = readFileSync(new URL(`showcase/${name}.mdx`, content), "utf8");
    assert.match(source, /^---\ntitle: .+\ndescription: .+\n(?:added: \d+\.\d+\.\d+\n)?---\n/, name);
    assert.ok(source.includes(`import ${component} from "../../../examples/showcase/${name}";`), name);
    assert.equal(source.match(/<Example /g)?.length, 1, name);
    assert.match(
      source,
      new RegExp(
        `<Example caption=".+">\\n {2}<${component} />\\n\\n {2}<ExampleCode example="showcase/${name}" />\\n</Example>`,
      ),
      name,
    );
  }
});

test("no page mentions an internal registry item", () => {
  for (const file of readdirSync(content, { recursive: true })) {
    if (!file.endsWith(".mdx")) continue;
    assert.doesNotMatch(readFileSync(new URL(file, content), "utf8"), /internal-/, file);
  }
});

test("pages import examples and link pages by relative path", () => {
  for (const file of readdirSync(content, { recursive: true })) {
    if (!file.endsWith(".mdx")) continue;
    const source = readFileSync(new URL(file, content), "utf8");
    // A code sample may import as a consumer does; the page's own imports may not.
    assert.doesNotMatch(source.replace(/^```[^\n]*\n[\s\S]*?^```$/gm, ""), /from ["']@\//, file);
    assert.doesNotMatch(source, /\]\(\/|^\[[^\]]+\]:\s*\/|(?:href|src)=\{?["'`]\//m, file);
    assert.doesNotMatch(source, /kindui\.dev(?!\/r\/)|localhost/, file);
    assert.doesNotMatch(source, /<include[^>]*>[^<]*examples\//, file);
    for (const [, example] of source.matchAll(/<ExampleCode example="([^"]+)" \/>/g)) {
      const url = new URL(`${example}.tsx`, examples);
      assert.ok(url.href.startsWith(examples.href) && existsSync(url), `${file}: ${example}`);
    }
  }
});

test("examples import only the frameworks, the package, ui components and other examples", () => {
  for (const file of readdirSync(examples, { recursive: true })) {
    if (!/\.(?:tsx?|vue|svelte)$/.test(file)) continue;
    const url = new URL(file, examples);
    const source = readFileSync(url, "utf8");
    for (const [, specifier] of source.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["']([^"']+)["']/g)) {
      const allowed =
        file === "conversation/host-virtualized.tsx" && specifier === "@tanstack/react-virtual"
          ? true
          : specifier.startsWith(".")
            ? new URL(specifier, url).href.startsWith(examples.href)
            : /^(?:react|vue|svelte|solid-js|@solidjs\/web|ai(?:\/test)?|@ai-sdk\/(?:react|vue|svelte|workflow\/client)|@kind-ui\/agent-ui(?:\/(?:core|experimental\/genui\/data-table|adapters\/ai-sdk(?:\/usage)?|markdown\/(?:math|mermaid)|highlight\/shiki|styles\.css))?|@ui-sdk\/core\/(?:shortcuts|trigger-menu)|@\/components\/ui\/.+)$/.test(
                specifier,
              );
      assert.ok(allowed, `${file}: ${specifier}`);
    }
  }
});

test("the sidebar has a Guides section listing every guide", () => {
  const root = JSON.parse(readFileSync(new URL("meta.json", content), "utf8"));
  const at = root.pages.indexOf("---Guides---");
  assert.deepEqual(root.pages.slice(at, at + 2), ["---Guides---", "...guides"]);
  const meta = JSON.parse(readFileSync(new URL("guides/meta.json", content), "utf8"));
  const files = readdirSync(new URL("guides/", content)).filter((file) => file.endsWith(".mdx"));
  assert.deepEqual([...meta.pages].sort(), files.map((file) => file.replace(/\.mdx$/, "")).sort());
  for (const name of meta.pages) {
    const source = readFileSync(new URL(`guides/${name}.mdx`, content), "utf8");
    assert.match(source, /^---\ntitle: .+\ndescription: .+\n---\n\nTo .+/, name);
  }
});

test("every binding's guide is a page", () => {
  for (const [name, { guide }] of Object.entries(catalogComponents)) {
    if (guide) assert.ok(existsSync(new URL(`${guide}.mdx`, content)), `${name}: ${guide}.mdx`);
  }
});
