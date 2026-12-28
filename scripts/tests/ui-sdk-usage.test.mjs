import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkUiSdkUsage } from "../check-ui-sdk-usage.mjs";

const fx = (name) => join(dirname(fileURLToPath(import.meta.url)), "fixtures", "ui-sdk-usage", name);

test("conforming tree passes", () => assert.deepEqual(checkUiSdkUsage(fx("ok"), {}), []));

test("bypassing UI SDK fails", () => {
  const errors = checkUiSdkUsage(fx("bad"), { "src/core/x.ts": "Not in spec" }).join("\n");
  assert.match(errors, /src\/core\/widget\/widget.ts: component must be defined with definePrimitive/);
  assert.match(
    errors,
    /src\/core\/genui\/blocks\/badge\/badge.ts: component must be defined with definePrimitive/,
  );
  assert.match(errors, /render file must use createParts/);
  assert.match(errors, /typed\.tsx: render file must use createParts/);
  assert.match(errors, /onKeyDown belongs in the primitive/);
  assert.match(errors, /not a spec exception/);
  assert.match(errors, /widget\/widget.ts: tabindex must come from UI SDK/);
  assert.match(errors, /widget\/scroller.ts: tabindex must come from UI SDK/);
  assert.match(errors, /widget\/field.ts: \.focus\( must come from UI SDK/);
  assert.match(errors, /styles\/widget.css: width on \[data-status-mark\] belongs in status-mark.css/);
  assert.match(errors, /styles\/widget.css: mask-size on \[data-status-mark\] belongs in status-mark.css/);
});

test("inline function and JSX defaults in React components fail", () => {
  const errors = checkUiSdkUsage(fx("bad"), {}).join("\n");
  assert.match(errors, /src\/react\/widget\.tsx:2: hoist this default/);
  assert.match(errors, /src\/react\/widget\.tsx:3: hoist this default/);
});

test("each new layer's hand-written behavior fails", () => {
  const errors = checkUiSdkUsage(fx("bad"), {}).join("\n");
  assert.match(errors, /src\/vue\/widget\.ts: onKeydown belongs in the primitive/);
  assert.match(errors, /src\/vue\/widget\.ts: imports \.\.\/\.\.\/core\/widget\/widget\.js/);
  assert.match(errors, /src\/svelte\/widget\/Part\.svelte: onkeydown= belongs in the primitive/);
  assert.match(errors, /src\/solid\/widget\.tsx: tabIndex belongs in the primitive/);
  assert.doesNotMatch(errors, /src\/(vue|svelte|solid)\/[\w/]*: render file must use createParts/);
});

test("listener shorthands, other layers and other file types fail", () => {
  const errors = checkUiSdkUsage(fx("bad"), {}).join("\n");
  assert.match(errors, /svelte\/widget\/Field\.svelte: \{onfocusout\} belongs in the primitive/);
  assert.match(errors, /solid\/widget\.tsx: onFocusIn belongs in the primitive/);
  assert.match(errors, /vue\/widget\.ts: imports \.\.\/react\/widget\.js/);
  assert.match(errors, /solid\/helper\.ts: Solid render files are \.tsx \(plan D4\)/);
});

test("composition files compose Kind components under the same rules", () => {
  const errors = checkUiSdkUsage(fx("bad"), {}).join("\n");
  assert.match(errors, /src\/vue\/ai-sdk-chat\.ts: tabIndex belongs in the primitive/);
  assert.match(errors, /src\/vue\/ai-sdk-chat\.ts: imports ai at runtime;/);
  assert.match(errors, /src\/web\/ai-sdk-chat\.ts: .*addEventListener\(/);
  assert.match(errors, /src\/react\/chat\.tsx: imports ai;/);
  assert.doesNotMatch(errors, /ai-sdk-chat(\.tsx?)?: render file must use createParts/);
});

test("no Lit, no client zod, and A2UI's libraries only inside generative UI's subpaths", () => {
  const errors = checkUiSdkUsage(fx("bad"), {}).join("\n");
  const has = (line) => assert.ok(errors.includes(line), line);
  has("src/core/genui/engine.ts: imports @a2ui/web_core/processing; use only @a2ui/web_core/state and");
  has("src/core/genui/engine.ts: imports lit; nothing in the package imports Lit");
  has("src/core/genui/engine.ts: imports @lit/context; nothing in the package imports Lit");
  has("src/core/genui/engine.ts: imports zod; no client entry bundles zod");
  has("src/core/index.ts: imports ./genui, inside src/core/genui/");
  has("src/core/index.ts: imports ../adapters/ai-sdk/genui/server.js, inside src/adapters/ai-sdk/genui/");
  has("src/adapters/ai-sdk/chat.ts: imports @a2ui/agent; only src/adapters/ai-sdk/genui/ imports it");
  has("src/adapters/ai-sdk/chat.ts: imports @a2ui/web_core/state; only src/core/genui/ imports it");
  has("src/react/a2ui.tsx: imports @a2ui/renderer; only @a2ui/web_core and @a2ui/agent are peers");
  has("src/core/genui/models.ts: imports SurfaceModel from @a2ui/web_core/state; only DataModel");
  has("src/core/genui/models.ts: imports * from @a2ui/web_core/state; only DataModel");
  has("src/adapters/ai-sdk/chat.ts: imports @kind-ui/agent-ui/experimental/genui; only render layers import");
  has("src/adapters/ai-sdk/chat.ts: imports zod; no client entry bundles zod");
  has("src/adapters/ai-sdk/chat.ts: imports lit; nothing in the package imports Lit");
});
