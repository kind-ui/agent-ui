#!/usr/bin/env node
// Fails when a component bypasses UI SDK (spec §2 "Building on UI SDK").
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const specPath = join(repoRoot, "docs/superpowers/specs/2026-11-14-agent-ui-design.md");

// `scrollTo(` and `scrollTop` must not match UI SDK APIs such as `createStickToBottom().scrollToBottom()`.
const matches = (source, pattern) =>
  pattern instanceof RegExp
    ? pattern.exec(source)?.[0]
    : pattern === "scrollTo"
      ? /\bscrollTo\s*\(/.test(source)
      : pattern === "scrollTop"
        ? /\bscrollTop\b/.test(source)
        : source.includes(pattern);

const CORE_EXEMPT_DIRS = new Set(["motion", "markdown", "genui"]);
const RENDER_FORBIDDEN = [
  "addEventListener",
  "onKeyDown",
  "onKeyUp",
  "tabIndex",
  "tabindex",
  ".focus(",
  "scrollTo",
  "scrollTop",
  "role=",
  "role:",
  'setAttribute("aria-',
];
const SHARED_FORBIDDEN = [
  "addEventListener",
  "tabIndex",
  "tabindex",
  ".focus(",
  "scrollTo",
  "scrollTop",
  "scrollIntoView",
  "role=",
  "role:",
  'setAttribute("aria-',
];
// Each render layer: its files, the framework spelling of hand-written behavior, and the packages it must not import.
const RENDER_LAYERS = [
  { layer: "react", files: /\.tsx$/, partsFrom: "@ui-sdk/react/primitive", forbidden: RENDER_FORBIDDEN },
  { layer: "web", files: /\.ts$/, partsFrom: "@ui-sdk/web", forbidden: RENDER_FORBIDDEN },
  {
    layer: "vue",
    files: /\.ts$/,
    shape: "Vue render files are .ts",
    forbidden: [
      ...SHARED_FORBIDDEN,
      /\bon(Key|Focus|Blur)\w*(?=\s*:)/,
      /(@|v-on:)(key(down|up)|focus(in|out)?|blur)\b/,
    ],
  },
  {
    layer: "svelte",
    files: /\.(ts|svelte)$/,
    shape: "Svelte render files are .ts or .svelte",
    // A component is its folder: `index.ts` and its `.svelte` parts count together.
    unit: (file) => file.slice(0, file.lastIndexOf("/")),
    forbidden: [
      ...SHARED_FORBIDDEN,
      /\{\s*on(key(down|up)|focus(in|out)?|blur)\s*\}/,
      /\bon(key(down|up)|focus(in|out)?|blur)=/,
      /\{@attach[^}]*focus/,
    ],
  },
  {
    layer: "solid",
    files: /\.tsx$/,
    shape: "Solid render files are .tsx",
    forbidden: [
      ...SHARED_FORBIDDEN,
      /\bon(Key(Down|Up)|Focus(In|Out)?|Blur)\b/,
      /\bon:(key(down|up)|focus(in|out)?|blur)\b/,
    ],
  },
];
const LAYER_PACKAGES = ["react", "react-dom", "vue", "svelte", "solid-js", "@solidjs/web", "ai"];
const OWN_PACKAGES = {
  react: ["react", "react-dom"],
  vue: ["vue"],
  svelte: ["svelte"],
  solid: ["solid-js", "@solidjs/web"],
};
// Kind class helpers pass UI SDK parts through; React's is a `.ts` file, which its layer doesn't scan. Messages
// providers only hand a component's roots the host's words, through the framework's context.
const RENDER_EXEMPT = new Set([
  "src/vue/internal/kind-class.ts",
  "src/svelte/internal/kind-class.ts",
  "src/react/internal/messages.tsx",
  "src/vue/internal/messages.ts",
  "src/svelte/internal/messages.ts",
  "src/solid/internal/messages.tsx",
]);
// Composition files render Kind components only, so they call no `createParts` and wrap no UI SDK component, but
// every forbidden pattern still applies (AI SDK bindings spec D2). They may import `ai` types; only the files that
// build a chat on `AbstractChat` import `ai` at runtime. Svelte's is its folder. A surface's Kind block maps load
// Data Table and Facts the same way.
const COMPOSITION = new Set([
  "src/react/genui/blocks.kind.tsx",
  "src/web/genui/blocks.kind.ts",
  "src/react/ai-sdk-chat.tsx",
  "src/vue/ai-sdk-chat.ts",
  "src/svelte/ai-sdk-chat",
  "src/solid/ai-sdk-chat.tsx",
  "src/web/ai-sdk-chat.ts",
]);
const AI_RUNTIME = new Set(["src/solid/ai-sdk-chat.tsx", "src/web/ai-sdk-chat.ts"]);
// A composition file listens only to these component events, never to keys, focus, presses or scrolling.
const COMPONENT_EVENTS = [
  "connectionretry",
  "composersubmit",
  "composersteer",
  "stop",
  "retry",
  "resend",
  "approve",
  "deny",
  "alwaysallow",
  "outputheightchange",
  "send",
  "edit",
  "regenerate",
  "downloadchat",
  "branchchange",
  "remove",
  "questionsubmit",
  "skip",
  "threadselect",
  "threadnew",
  "threadrename",
  "threaddelete",
  "loadmore",
  "pick",
  "ratingchange",
  "rowschange",
  "markschange",
  "keep",
  "undo",
  "expandedchange",
  "restore",
];
const COMPOSITION_LISTENER = new RegExp(
  `addEventListener\\((?!\\s*["'\`](?:${COMPONENT_EVENTS.join("|")})["'\`])`,
);
const KIND_CLASS = "/internal/kind-class.ts";
// Generative UI's subpaths (spec §2 "Layers"), which `.` and `./core` never reach.
const GENUI = "src/core/genui/";
const GENUI_SERVER = "src/adapters/ai-sdk/genui/";
const WEB_CORE_LEAVES = ["@a2ui/web_core/state", "@a2ui/web_core/expressions"];
// `./state`'s surface models validate with zod; its data model doesn't.
const STATE_NAMES = new Set(["DataModel", "DataSubscription", "MAX_ARRAY_INDEX"]);
const GENUI_ENTRIES =
  /^@kind-ui\/agent-ui\/(experimental\/genui(\/[\w-]+)?|adapters\/ai-sdk\/experimental\/genui(\/server)?)$/;
const RENDER_FILE = /^src\/(react|web|vue|svelte|solid)\//;

/** Names a file takes from `@a2ui/web_core/state`, with `*` for a namespace, `export *` or a dynamic import. */
function stateImports(source) {
  const names = [];
  const clauses = source.matchAll(
    /(?:import|export)\s+(?:type\s+)?(\{[^}]*\}|\*(?:\s+as\s+\w+)?|\w+)\s*from\s*["']@a2ui\/web_core\/state["']|import\s*\(\s*["']@a2ui\/web_core\/state["']/g,
  );
  for (const [, clause = "*"] of clauses) {
    if (!clause.startsWith("{")) names.push("*");
    else
      for (const binding of clause.slice(1, -1).split(",")) {
        const name = binding
          .replace(/^\s*type\s+/, "")
          .split(/\s+as\s+/)[0]
          .trim();
        if (name) names.push(name);
      }
  }
  return names;
}
const SOURCE_FILES = /\.(ts|tsx|svelte|vue|mjs|js)$/;
const CORE_FORBIDDEN = [
  "addEventListener",
  ".focus(",
  "scrollTo",
  "scrollTop",
  "tabindex",
  'setAttribute("role"',
  'setAttribute("aria-',
];

/** Reads the "Exception" column of the spec §2 "Building on UI SDK" table. */
export function specExceptions(markdown = readFileSync(specPath, "utf8")) {
  const start = markdown.indexOf("### Building on UI SDK");
  if (start === -1) throw new Error(`${specPath}: missing "### Building on UI SDK" section`);
  const end = markdown.indexOf("\n### ", start + 1);
  const section = markdown.slice(start, end === -1 ? undefined : end);
  const rows = section.split("\n").filter((line) => line.trim().startsWith("|"));
  const cells = rows.map((row) => row.trim().slice(1).split(" | ")[0].trim());
  const header = cells.indexOf("Exception");
  if (header === -1) throw new Error(`${specPath}: missing exception table`);
  return new Set(cells.slice(header + 1).filter((cell) => !/^-+$/.test(cell)));
}

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

/**
 * The selectors that reach a status mark: `[data-status-mark]`, and the part attribute and `data-slot` of every core
 * slot that writes it.
 */
function statusMarkSelectors(coreDir) {
  const selectors = new Set(["[data-status-mark]"]);
  for (const path of walk(coreDir).filter((f) => f.endsWith(".ts"))) {
    const source = stripComments(readFileSync(path, "utf8"));
    const component = relative(coreDir, dirname(path)).split(sep)[0];
    for (const { index } of source.matchAll(/["']data-status-mark["']\s*:/g)) {
      const before = source.slice(0, index);
      const slotAt = before.search(
        /["']?[\w-]+["']?\s*:\s*slot(<[^(]*>)?\(\{(?![\s\S]*\bslot(<[^(]*>)?\(\{)/,
      );
      const slot = slotAt === -1 ? undefined : /["']?([\w-]+)["']?\s*:/.exec(before.slice(slotAt))?.[1];
      const own = before.slice(slotAt === -1 ? 0 : slotAt);
      for (const [, name, value] of own.matchAll(/["']data-([\w-]+-part)["']\s*:\s*["']([\w-]+)["']/g)) {
        selectors.add(`[data-${name}="${value}"]`);
      }
      if (slot && component && path.endsWith(`${component}/${component}.ts`)) {
        selectors.add(`[data-slot="kind-${component}-${slot}"]`);
      }
    }
  }
  return [...selectors];
}

const MARK_PROPERTIES = /^(mask(-[\w-]+)?|width|height|inline-size|block-size|min-width|min-height)$/;

/** Each declaration with the selectors of the rules it sits in, outermost first. */
function declarations(css) {
  const found = [];
  const stack = [];
  let text = "";
  for (const char of css.replace(/\/\*[\s\S]*?\*\//g, "")) {
    if (char === "{") {
      stack.push(text.trim());
      text = "";
    } else if (char === "}") {
      const rest = text.trim();
      if (rest) found.push({ rules: [...stack], declaration: rest });
      stack.pop();
      text = "";
    } else if (char === ";") {
      found.push({ rules: [...stack], declaration: text.trim() });
      text = "";
    } else {
      text += char;
    }
  }
  return found;
}

const camelCase = (name) => name.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const importsFrom = (source, name, specifier) =>
  new RegExp(`import\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from\\s*["']${specifier}["']`).test(source);

/**
 * @param {string} root package root containing `src/`
 * @param {Record<string, string>} exceptions file path (relative to root) → spec exception cell
 * @returns {string[]} errors
 */
// Lines where a parameter or destructuring default is a function or JSX.
function inlineDefaultLines(file) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const lines = [];
  const visit = (node) => {
    if ((ts.isBindingElement(node) || ts.isParameter(node)) && node.initializer) {
      let value = node.initializer;
      while (
        ts.isParenthesizedExpression(value) ||
        ts.isAsExpression(value) ||
        ts.isSatisfiesExpression(value)
      )
        value = value.expression;
      if (
        ts.isArrowFunction(value) ||
        ts.isFunctionExpression(value) ||
        ts.isJsxElement(value) ||
        ts.isJsxSelfClosingElement(value) ||
        ts.isJsxFragment(value)
      )
        lines.push(source.getLineAndCharacterOfPosition(value.getStart()).line + 1);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return lines;
}

export function checkUiSdkUsage(root, exceptions) {
  const errors = [];
  const rel = (path) => relative(root, path).split(sep).join("/");
  const coreDir = join(root, "src/core");

  // Rule 1: one definePrimitive per core component, and per generative UI block (`core/genui/blocks/<name>/`).
  const blocksDir = join(coreDir, "genui", "blocks");
  const folders = [
    ...(existsSync(coreDir) ? readdirSync(coreDir) : [])
      .filter((name) => !CORE_EXEMPT_DIRS.has(name))
      .map((name) => ({ name, folder: `src/core/${name}`, up: "\\.\\." })),
    ...(existsSync(blocksDir) ? readdirSync(blocksDir) : []).map((name) => ({
      name,
      folder: `src/core/genui/blocks/${name}`,
      up: "\\.\\./\\.\\./\\.\\.",
    })),
  ];
  for (const { name, folder, up } of folders) {
    if (!statSync(join(root, folder)).isDirectory()) continue;
    const file = `${folder}/${name}.ts`;
    const path = join(root, file);
    const source = existsSync(path) ? stripComments(readFileSync(path, "utf8")) : "";
    const calls = source.match(/\bdefinePrimitive\s*(<[^>]*>)?\s*\(/g) ?? [];
    const exported = new RegExp(
      `export\\s+const\\s+${camelCase(name)}Primitive\\b[^=]*=\\s*definePrimitive\\b`,
    ).test(source);
    // `core/define-primitive.ts` is UI SDK's, for actions offered only while available.
    const imported =
      importsFrom(source, "definePrimitive", "@ui-sdk/core") ||
      importsFrom(source, "definePrimitive", `${up}/define-primitive\\.js`);
    if (!imported || calls.length !== 1 || !exported) {
      errors.push(`${file}: component must be defined with definePrimitive`);
    }
  }

  // Rules 2 and 3: render files use createParts or wrap a UI SDK component, with no hand-written behavior, and
  // import core only through `@kind-ui/agent-ui/core` and no other layer.
  for (const {
    layer,
    files,
    shape,
    partsFrom = `@ui-sdk/${layer}/primitive`,
    unit,
    forbidden,
  } of RENDER_LAYERS) {
    const units = new Map();
    for (const path of walk(join(root, "src", layer))) {
      const file = rel(path);
      if (!files.test(file)) {
        const dotfile = /(^|\/)\.[^/]*$/.test(file);
        if (shape && !dotfile && !file.endsWith(KIND_CLASS)) errors.push(`${file}: ${shape} (plan D4)`);
        continue;
      }
      if (RENDER_EXEMPT.has(file)) continue;
      const source = stripComments(readFileSync(path, "utf8"));
      const key = unit ? unit(file) : file;
      const composition = COMPOSITION.has(key);
      units.set(key, `${units.get(key) ?? ""}\n${source}`);
      for (const pattern of composition
        ? [...forbidden.filter((each) => each !== "addEventListener"), COMPOSITION_LISTENER]
        : forbidden) {
        const found = matches(source, pattern);
        if (found)
          errors.push(
            `${file}: ${pattern instanceof RegExp ? found : pattern} belongs in the primitive (UI SDK)`,
          );
      }
      const valueSource = source.replace(/import\s+type\b[^"']*["'][^"']+["']\s*;?/g, "");
      const specifiers = [
        ...(composition ? valueSource : source).matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g),
      ].map((m) => m[1]);
      for (const specifier of specifiers) {
        const pkg = specifier.startsWith("@")
          ? specifier.split("/").slice(0, 2).join("/")
          : specifier.split("/")[0];
        if (pkg === "ai" && AI_RUNTIME.has(file)) continue;
        if (pkg === "ai" && composition) {
          errors.push(
            `${file}: imports ai at runtime; only Solid's and Web's ai-sdk-chat may, others use \`import type\``,
          );
          continue;
        }
        const crossLayer =
          (/^@ui-sdk\/(?!core$)/.test(pkg) && pkg !== `@ui-sdk/${layer}`) ||
          (LAYER_PACKAGES.includes(pkg) && !OWN_PACKAGES[layer]?.includes(pkg));
        const otherLayer = /^(?:\.\.\/)+(react|web|vue|svelte|solid)\//.exec(specifier)?.[1];
        if (crossLayer || /^(\.\.\/)+core(\/|$)/.test(specifier) || (otherLayer && otherLayer !== layer)) {
          errors.push(
            `${file}: imports ${specifier}; a render file imports core through @kind-ui/agent-ui/core and no other layer`,
          );
        }
      }
    }
    for (const [key, source] of units) {
      if (COMPOSITION.has(key)) continue;
      const usesParts = importsFrom(source, "createParts", partsFrom) && /\bcreateParts\s*\(/.test(source);
      // Web entries register their elements on import, so a bare `import "@ui-sdk/web/<name>"` wraps one too.
      // Type-only imports and the agent bridge wrap nothing.
      const valueImports = source.replace(/import\s+type\b[^;]*;/g, "");
      const wrapsComponent = new RegExp(
        `(from|import)\\s*["']@ui-sdk/${layer}/(?!(primitive|agent)["'])[\\w-]+["']`,
      ).test(valueImports);
      if (!usesParts && !wrapsComponent) {
        errors.push(`${key}: render file must use createParts or wrap a UI SDK component`);
      }
    }
  }

  // Rule 4: core files use UI SDK behaviors unless listed as a spec exception.
  for (const path of walk(coreDir).filter((f) => f.endsWith(".ts"))) {
    const file = rel(path);
    if (Object.hasOwn(exceptions, file)) continue;
    // A tabindex whose value comes from a UI SDK focus helper (`roving.tabIndex(state, part)`) is UI SDK's, so is
    // focus a roving group, a grid or a UI SDK `create…Controller()` moves (`roving.focus(key)`, `grid.focus(cell)`,
    // `controller.focus()`, the helper imported or passed in), and so is a static `tabindex: "0"` in a slot that
    // declares UI SDK's `focus: "tab-stop"`.
    const viewportHelper = file === "src/core/scroll-viewport.ts";
    const source = stripComments(readFileSync(path, "utf8"))
      .replace(/\btabindex\??: (?:number \| string|"string")|props\.tabindex/g, (match) =>
        viewportHelper ? "" : match,
      )
      .replace(/\btabindex["']?\s*:\s*[\w.?]+\.tabIndex\(/g, "")
      .replace(/\btabindex["']?\s*:\s*scrollTabIndex\(props\)/g, (match, offset, whole) => {
        const slot = whole.slice(whole.lastIndexOf("viewport: slot<", offset), offset);
        return /^viewport: slot<[^>]*\bScrollViewportProps>/.test(slot) &&
          /\bfocus\s*:\s*["']tab-stop["']/.test(slot)
          ? ""
          : match;
      })
      .replace(/\b(?:roving|grid)\.focus\(/g, "")
      .replace(/\bcontroller\.focus\(/g, (match, _offset, whole) =>
        /\bconst controller = (?:\w+\.)?create\w+Controller\(/.test(whole) ? "" : match,
      )
      .replace(/\btabindex["']?\s*:\s*["']0["']/g, (match, offset, whole) => {
        const slot = whole.slice(whole.lastIndexOf("slot(", offset), offset);
        return /\bfocus\s*:\s*["']tab-stop["']/.test(slot) ? "" : match;
      });
    for (const pattern of CORE_FORBIDDEN) {
      if (matches(source, pattern)) {
        errors.push(`${file}: ${pattern} must come from UI SDK (or be a spec §2 exception)`);
      }
    }
  }

  // Rule 6: only status-mark.css sizes or masks the status mark; components set `--kind-status-mark-size`, so its
  // glyph stays centered at every size.
  const marks = statusMarkSelectors(coreDir);
  for (const path of walk(join(root, "src/styles")).filter((f) => f.endsWith(".css"))) {
    const file = rel(path);
    if (file.endsWith("/status-mark.css")) continue;
    for (const { rules, declaration } of declarations(readFileSync(path, "utf8"))) {
      const property = declaration.split(":")[0].trim();
      if (!MARK_PROPERTIES.test(property)) continue;
      const mark = marks.find((selector) => rules.some((rule) => rule.includes(selector)));
      if (mark)
        errors.push(
          `${file}: ${property} on ${mark} belongs in status-mark.css; set --kind-status-mark-size`,
        );
    }
  }

  // Rule 7: no Lit anywhere, no zod on the client, and A2UI's libraries stay inside generative UI's subpaths.
  const specifiersOf = (source) =>
    [...source.matchAll(/(?:from|import|require)\s*\(?\s*["'`]([^"'`$]+)["'`]/g)].map((m) => m[1]);
  for (const path of walk(join(root, "src")).filter((f) => SOURCE_FILES.test(f))) {
    const file = rel(path);
    const server = file.startsWith(GENUI_SERVER);
    const source = stripComments(readFileSync(path, "utf8"));
    for (const name of stateImports(source).filter((name) => !STATE_NAMES.has(name))) {
      errors.push(
        `${file}: imports ${name} from @a2ui/web_core/state; only ${[...STATE_NAMES].join(", ")} leave out zod`,
      );
    }
    for (const specifier of specifiersOf(source)) {
      if (/^(lit|lit-html|lit-element|@lit\/[\w.-]+)(\/|$)/.test(specifier)) {
        errors.push(`${file}: imports ${specifier}; nothing in the package imports Lit`);
      } else if (/^zod(\/|$)/.test(specifier)) {
        if (!server) errors.push(`${file}: imports ${specifier}; no client entry bundles zod`);
      } else if (/^@a2ui\/web_core(\/|$)/.test(specifier)) {
        if (!WEB_CORE_LEAVES.includes(specifier)) {
          errors.push(`${file}: imports ${specifier}; use only ${WEB_CORE_LEAVES.join(" and ")}`);
        } else if (!file.startsWith(GENUI)) {
          errors.push(`${file}: imports ${specifier}; only ${GENUI} imports it`);
        }
      } else if (/^@a2ui\/agent(\/|$)/.test(specifier)) {
        if (!server) errors.push(`${file}: imports ${specifier}; only ${GENUI_SERVER} imports it`);
      } else if (/^@a2ui\//.test(specifier)) {
        errors.push(`${file}: imports ${specifier}; only @a2ui/web_core and @a2ui/agent are peers`);
      } else if (GENUI_ENTRIES.test(specifier)) {
        if (!RENDER_FILE.test(file) && !file.startsWith(GENUI) && !server)
          errors.push(`${file}: imports ${specifier}; only render layers import generative UI's entries`);
      } else if (specifier.startsWith(".")) {
        const target = `${rel(resolve(dirname(path), specifier))}/`;
        for (const subpath of [GENUI, GENUI_SERVER]) {
          if (target.startsWith(subpath) && !file.startsWith(subpath))
            errors.push(`${file}: imports ${specifier}, inside ${subpath}, which only its own entry exports`);
        }
      }
    }
  }

  // Rule 8: the React Compiler bails out on a function or JSX default, leaving the whole component unmemoized.
  const reactDir = join(root, "src/react");
  for (const file of existsSync(reactDir) ? walk(reactDir).filter((path) => path.endsWith(".tsx")) : []) {
    for (const line of inlineDefaultLines(file)) {
      errors.push(
        `${rel(file)}:${line}: hoist this default to a module constant (React Compiler can't compile it inline)`,
      );
    }
  }

  // Rule 5: every exception is a real file and a real spec §2 row.
  const allowed = specExceptions();
  for (const [file, exception] of Object.entries(exceptions)) {
    if (!allowed.has(exception)) {
      errors.push(`${file}: "${exception}" is not a spec exception (spec §2 "Building on UI SDK")`);
    }
    if (!existsSync(join(root, file))) errors.push(`${file}: exception file does not exist`);
  }

  return errors;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const exceptions = JSON.parse(readFileSync(join(repoRoot, "scripts/ui-sdk-exceptions.json"), "utf8"));
  const errors = checkUiSdkUsage(join(repoRoot, "packages/agent-ui"), exceptions);
  for (const error of errors) console.error(error);
  if (errors.length > 0) process.exit(1);
  console.log("ui-sdk usage: ok");
}
