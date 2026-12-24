import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { findA2uiImports, findForbiddenImports, findGenuiInStableEntries } from "../check-package.mjs";

const dir = mkdtempSync(join(tmpdir(), "check-package-"));
after(() => rmSync(dir, { recursive: true, force: true }));
let serial = 0;
const fixtureWith = (source) => {
  const file = join(dir, `${serial++}.js`);
  writeFileSync(file, source);
  return file;
};

test("a React import is forbidden", () =>
  assert.deepEqual(findForbiddenImports([fixtureWith('import "react"')]), ["react"]));

test("subpaths, reexports and dynamic imports of react-dom and ai are forbidden", () =>
  assert.deepEqual(
    findForbiddenImports([
      fixtureWith('import { jsx } from "react/jsx-runtime";\nexport { x } from "react-dom/client";'),
      fixtureWith('const ai = await import("ai");'),
    ]),
    ["react", "react-dom", "ai"],
  ));

test("other packages, look-alike names and comments pass", () =>
  assert.deepEqual(
    findForbiddenImports([
      fixtureWith(
        'import { definePrimitive } from "@ui-sdk/core";\nimport "./ai.js";\nimport "react-markdown";',
      ),
      fixtureWith('/** Pass it the messages from `import { useChat } from "ai"`. */'),
    ]),
    [],
  ));

test("@a2ui/* is named only inside generative UI's subpaths, and only their leaves and peers", () => {
  const dist = mkdtempSync(join(dir, "dist-"));
  const file = (path, source) => {
    mkdirSync(join(dist, dirname(path)), { recursive: true });
    writeFileSync(join(dist, path), source);
    return join(dist, path);
  };
  assert.deepEqual(
    findA2uiImports(dist, [
      file("core/genui/index.js", 'import { DataModel } from "@a2ui/web_core/state";'),
      file("core/genui/index.d.ts", 'export type { DataModel } from "@a2ui/web_core/state";'),
      file("adapters/ai-sdk/genui/server.js", 'export { validatePayload } from "@a2ui/agent";'),
      file("core/index.d.ts", 'export type { DataModel } from "@a2ui/web_core/state";'),
      file("core/genui/engine.js", 'import("@a2ui/web_core/processing");'),
    ]),
    ["core/index.d.ts: @a2ui/web_core/state", "core/genui/engine.js: @a2ui/web_core/processing"],
  );
});

test("only experimental entries reach generative UI's modules", () => {
  const dist = mkdtempSync(join(dir, "dist-"));
  const file = (path, source) => {
    mkdirSync(join(dist, dirname(path)), { recursive: true });
    writeFileSync(join(dist, path), source);
  };
  file("index.js", 'export * from "./core/index.js";');
  file("index.d.ts", 'export * from "./core/index.js";');
  file("core/index.js", 'export { x } from "./x.js";');
  file("core/index.d.ts", 'export type { Node } from "./genui/nodes.js";');
  file("core/x.js", "export const x = 1;");
  file("core/genui/nodes.d.ts", "export type Node = {};");
  file("core/genui/index.js", 'export * from "./nodes.js";');
  file("adapters/ai-sdk/index.js", 'const surface = () => import("./genui/surface.js");');
  file("adapters/ai-sdk/genui/surface.js", "export {};");
  const entry = (path) => ({ types: `./dist/${path}.d.ts`, default: `./dist/${path}.js` });
  assert.deepEqual(
    findGenuiInStableEntries(dist, {
      ".": entry("index"),
      "./genui": entry("core/genui/index"),
      "./experimental/genui": entry("core/genui/index"),
      "./adapters/ai-sdk": entry("adapters/ai-sdk/index"),
      "./styles.css": "./dist/styles/agent-ui.css",
    }),
    [
      ".: core/genui/nodes.d.ts",
      "./genui: core/genui/index.js",
      "./adapters/ai-sdk: adapters/ai-sdk/genui/surface.js",
    ],
  );
});
