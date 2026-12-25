import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mock, test } from "node:test";
import { attachmentsPrimitive, previewFramePrimitive, toolFramePrimitive } from "@kind-ui/agent-ui/core";

/**
 * A surface and its document, enough for the helper's `bind`: the Fullscreen API resolves, or rejects with
 * `fullscreen: false`, and `fullscreenchange` reaches the listeners `leaveFullScreen` calls.
 */
const surface = ({ fullscreen = true } = {}) => {
  const listeners = new Set();
  const focused = [];
  const doc = {
    body: { tag: "body" },
    activeElement: null,
    fullscreenElement: null,
    fullscreenEnabled: fullscreen,
    addEventListener: (type, listener) => type === "fullscreenchange" && listeners.add(listener),
    removeEventListener: (_, listener) => listeners.delete(listener),
    exitFullscreen: async () => {
      doc.fullscreenElement = null;
    },
  };
  const toggle = {
    isConnected: true,
    focus: () => {
      focused.push("toggle");
      doc.activeElement = toggle;
    },
  };
  const el = {
    ownerDocument: doc,
    parentElement: { getBoundingClientRect: () => ({ height: 320 }) },
    contains: (node) => node === toggle || node === el,
    querySelector: () => toggle,
    removeAttribute() {},
    focus() {},
    requestFullscreen: async () => {
      doc.fullscreenElement = el;
    },
  };
  const leaveFullScreen = () => {
    doc.fullscreenElement = null;
    for (const listener of listeners) listener();
  };
  return { el, doc, toggle, focused, leaveFullScreen };
};

const bound = (frame, options) => {
  const fake = surface(options);
  const unbind = frame.api.fullScreen.bind(fake.el);
  return { ...fake, unbind };
};

test("without a surface there's nothing to show, so expand is refused and not offered", () => {
  const frame = previewFramePrimitive({ src: "https://example.com" });
  assert.equal(frame.api.expand, undefined);
  assert.equal(frame.api.fullScreen.expand(), false);
  assert.equal(frame.get().expanded, false);
  const { unbind } = bound(frame);
  assert.equal(typeof frame.api.expand, "function");
  frame.api.expand();
  unbind();
  assert.equal(frame.get().expanded, false, "a surface that leaves takes full screen with it");
  frame.destroy();
});

test("an expand from outside moves focus in, uses the Fullscreen API, and gives focus back", async () => {
  const frame = previewFramePrimitive({ src: "https://example.com" });
  const { doc, el, focused, leaveFullScreen } = bound(frame);
  const before = { isConnected: true, focus: () => focused.push("before") };
  doc.activeElement = before;
  frame.api.expand();
  await Promise.resolve();
  assert.equal(doc.fullscreenElement, el);
  assert.deepEqual(focused, ["toggle"]);
  assert.equal(frame.get().held, 320, "the root keeps its height in the page");
  leaveFullScreen();
  assert.equal(frame.get().expanded, false, "Escape in the browser's full screen puts it back");
  assert.deepEqual(focused, ["toggle", "before"]);
  frame.destroy();
});

test("a press that left focus on the body, as Safari's does, gives focus to the toggle on leaving", async () => {
  const frame = previewFramePrimitive({ src: "https://example.com" });
  const { doc, el, focused, leaveFullScreen } = bound(frame);
  doc.activeElement = doc.body;
  frame.api.expand();
  await Promise.resolve();
  const inFrame = { tag: "iframe" };
  el.contains = (node) => node === inFrame || node === el;
  doc.activeElement = inFrame;
  leaveFullScreen();
  assert.deepEqual(focused, ["toggle", "toggle"]);
  frame.destroy();
});

test("full screen offers zoom only while it's over the window, steps through its levels and stops at their ends", () => {
  const frame = previewFramePrimitive({ src: "https://example.com" });
  const { api } = frame;
  bound(frame);
  assert.equal(typeof api.expand, "function");
  assert.equal(api.collapse, undefined);
  assert.equal(api.zoomIn, undefined);

  assert.equal(api.expand(), true);
  assert.equal(frame.get().expanded, true);
  assert.equal(api.expand, undefined);
  assert.equal(api.resetZoom, undefined, "at 100% there's nothing to reset");

  const zooms = [];
  while (api.zoomIn?.()) zooms.push(frame.get().zoom);
  assert.deepEqual(zooms, [1.25, 1.5, 2]);
  assert.equal(api.zoomIn, undefined, "2 is the last level");
  assert.equal(api.resetZoom(), true);
  assert.equal(frame.get().zoom, 1);
  while (api.zoomOut?.()) zooms.push(frame.get().zoom);
  assert.deepEqual(zooms.slice(3), [0.75, 0.5]);

  assert.equal(api.collapse(), true);
  assert.deepEqual(
    [frame.get().expanded, frame.get().zoom],
    [false, 1],
    "the page shows at its own size again",
  );
  frame.destroy();
});

test("zoom keys work only over the window, not from a text field or with a modifier", () => {
  const frame = previewFramePrimitive({ src: "https://example.com" });
  bound(frame);
  const key = (key, extra = {}) => {
    let prevented = false;
    frame.api.fullScreen.keydown({ key, target: null, preventDefault: () => (prevented = true), ...extra });
    return prevented;
  };
  assert.equal(key("+"), false);
  frame.api.expand();
  assert.equal(key("+"), true);
  assert.equal(frame.get().zoom, 1.25);
  assert.equal(key("+", { ctrlKey: true }), false);
  assert.equal(key("-"), true);
  assert.equal(key("-"), true);
  assert.equal(frame.get().zoom, 0.75);
  assert.equal(key("0"), true);
  assert.equal(frame.get().zoom, 1);
  frame.destroy();
});

test("Ctrl+wheel and a pinch zoom once a frame, and a frame's zoom ends on a level", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const frames = [];
  globalThis.requestAnimationFrame = (run) => frames.push(run);
  globalThis.cancelAnimationFrame = () => {};
  const frame = previewFramePrimitive({ src: "https://example.com" });
  bound(frame);
  frame.api.expand();
  let writes = 0;
  frame.subscribe(() => writes++);
  const wheel = (deltaY, ctrlKey = true) =>
    frame.api.fullScreen.wheel({ deltaY, ctrlKey, preventDefault() {} });
  wheel(-100, false);
  assert.equal(frames.length, 0, "a plain wheel scrolls");
  for (let i = 0; i < 10; i++) wheel(-4);
  assert.equal(writes, 0, "nothing changes between frames");
  frames.shift()();
  assert.equal(writes, 1, "ten events, one change");
  assert.ok(frame.get().zoom > 1 && frame.get().zoom < 1.25);
  mock.timers.tick(150);
  assert.equal(frame.get().zoom, 1.25, "the gesture ends on the nearest level");
  wheel(-10_000);
  mock.timers.tick(150);
  assert.equal(frame.get().zoom, 2);
  frame.destroy();
  mock.timers.reset();
  delete globalThis.requestAnimationFrame;
  delete globalThis.cancelAnimationFrame;
});

const settle = () => new Promise((resolve) => setImmediate(resolve));

const view = () => {
  const posted = [];
  const tool = toolFramePrimitive({
    label: "Map",
    resource: { uri: "ui://map", mimeType: "text/html;profile=mcp-app", text: "<p>map</p>" },
  });
  const fake = bound(tool);
  const app = tool.api.connect((message) => posted.push(message));
  app.receive({ jsonrpc: "2.0", id: 0, method: "ui/initialize", params: {} });
  app.receive({ jsonrpc: "2.0", method: "ui/notifications/initialized" });
  let id = 0;
  const ask = (mode) => {
    id += 1;
    const asked = id;
    app.receive({ jsonrpc: "2.0", id: asked, method: "ui/request-display-mode", params: { mode } });
    return async () => {
      await settle();
      return posted.find((message) => message.id === asked)?.result?.mode;
    };
  };
  const decision = () => ({ approvalId: tool.get().approval.approvalId, generation: 0 });
  const confirmation = () => tool.api.approvalState(tool.get());
  return { tool, ask, decision, confirmation, posted, ...fake };
};

test("a view's full screen waits for a person, and a denial refuses it again", async () => {
  const { tool, ask, decision, confirmation } = view();
  const answer = ask("fullscreen");
  await settle();
  assert.equal(tool.get().expanded, false, "a view can't take the window by itself");
  assert.equal(confirmation().label, "Allow Map to show full screen?");
  assert.equal(confirmation().approveLabel, "Show");
  confirmation().onDeny(decision(), { source: "mouse" });
  assert.equal(await answer(), "inline");
  assert.equal(await ask("fullscreen")(), "inline");
  assert.equal(tool.get().approval.state, "responded", "nothing new to decide");
  tool.destroy();
});

test("a view a person put back can't go full screen again", async () => {
  const { tool, ask, decision, confirmation, posted } = view();
  const answer = ask("fullscreen");
  await settle();
  confirmation().onApprove(decision(), { source: "mouse" });
  assert.equal(await answer(), "fullscreen");
  assert.equal(tool.get().expanded, true);
  tool.api.fullScreen.collapse();
  assert.deepEqual(posted.at(-1).params, { displayMode: "inline" });
  assert.equal(await ask("fullscreen")(), "inline");
  assert.equal(tool.get().expanded, false);
  tool.destroy();
});

test("a view without a surface stays inline", async () => {
  const { tool, ask, unbind } = view();
  unbind();
  assert.equal(await ask("fullscreen")(), "inline");
  assert.equal(tool.get().approval, undefined, "no one is asked");
  tool.destroy();
});

test("Retry on a failed upload takes no second request until the host changes the item", () => {
  const retries = [];
  const failed = { id: "a", name: "a.png", error: "upload" };
  const attachments = attachmentsPrimitive({ items: [failed], onRetry: (id) => retries.push(id) });
  attachments.api.retry("a");
  attachments.api.retry("a");
  assert.deepEqual(retries, ["a"]);
  attachments.setOptions({
    items: [{ ...failed, error: undefined, progress: 10 }],
    onRetry: (id) => retries.push(id),
  });
  attachments.setOptions({ items: [failed], onRetry: (id) => retries.push(id) });
  attachments.api.retry("a");
  assert.deepEqual(retries, ["a", "a"]);
  attachments.destroy();
});

// UI SDK's development build lists an instance's controlled keys, which the agent snapshot reads as the host's.
const controlledScript = `
import { codeBlockPrimitive, previewFramePrimitive, toolFramePrimitive } from "@kind-ui/agent-ui/core";
const controlled = {};
globalThis[Symbol.for("ui-sdk.devtools@1")] = {
  emit: (event) => {
    if (event.type === "instance" && event.action === "create") controlled[event.component] = event.controlled;
  },
};
for (const primitive of [codeBlockPrimitive, previewFramePrimitive, toolFramePrimitive]) primitive({ id: "x" }).destroy();
process.stdout.write(JSON.stringify(controlled));
`;

test("full screen and zoom aren't listed as controlled, since no option sets them", () => {
  const output = execFileSync(
    process.execPath,
    ["--conditions=development", "--input-type=module", "-e", controlledScript],
    { cwd: new URL("../..", import.meta.url), encoding: "utf8" },
  );
  const lists = Object.values(JSON.parse(output));
  assert.equal(lists.length, 3);
  for (const keys of lists) {
    assert.ok(!keys.includes("expanded") && !keys.includes("zoom"), keys.join(", "));
  }
});
