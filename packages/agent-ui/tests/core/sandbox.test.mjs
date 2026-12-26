import assert from "node:assert/strict";
import { test } from "node:test";
import { previewFramePrimitive, toolFramePrimitive } from "@kind-ui/agent-ui/core";
import {
  frameBlock,
  mountFrame,
  sameSource,
  sandboxPolicy,
  webUrl,
  withPolicy,
} from "../../dist/core/sandbox.js";
import { createAppHost, FrameRequestError } from "../../dist/core/tool-frame/app-host.js";

const PAGE = "https://app.example.com";

// A container whose iframe records the order its attributes were set and the page it joined.
const fakeContainer = () => {
  const view = new EventTarget();
  view.location = { origin: PAGE };
  const content = {
    posted: [],
    postMessage(message, origin) {
      this.posted.push({ message, origin });
    },
  };
  const frames = [];
  const document = {
    defaultView: view,
    baseURI: `${PAGE}/chat`,
    createElement: () => {
      const writes = [];
      const iframe = Object.assign(new EventTarget(), {
        contentWindow: content,
        attrs: {},
        writes,
        removed: false,
        setAttribute(name, value) {
          this.attrs[name] = value;
          writes.push(name);
        },
        remove() {
          this.removed = true;
        },
      });
      for (const name of ["srcdoc", "src"]) {
        Object.defineProperty(iframe, name, {
          set(value) {
            writes.push(name);
            this[`_${name}`] = value;
          },
          get() {
            return this[`_${name}`];
          },
        });
      }
      return iframe;
    },
  };
  const container = {
    ownerDocument: document,
    append: (iframe) => {
      iframe.writes.push("append");
      frames.push(iframe);
    },
  };
  const send = (data, { source = content, origin = "null" } = {}) =>
    view.dispatchEvent(Object.assign(new Event("message"), { data, source, origin }));
  const load = () => frames.at(-1).dispatchEvent(new Event("load"));
  return { container, content, frames, send, load };
};

const recorder = () => {
  const events = { loads: 0, navigations: 0, messages: [] };
  return {
    events,
    handlers: {
      onLoad: () => events.loads++,
      onNavigate: () => events.navigations++,
      onMessage: (message) => events.messages.push(message),
    },
  };
};

test("an empty preview reports no content before and after binding", () => {
  const preview = previewFramePrimitive({ html: " \n" });
  const { container } = fakeContainer();
  const unbind = previewFramePrimitive.slots.view.bind(container, preview.part("view"));
  try {
    assert.equal(preview.get().phase, "empty");
    assert.match(preview.get().status, /no preview/i);
  } finally {
    unbind();
    preview.destroy();
  }
});

test("a preview without a load event stays available and accepts a late load", ({ mock }) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const preview = previewFramePrimitive({ html: "<h1>Preview</h1>" });
  const { container, load } = fakeContainer();
  const part = preview.part("view");
  const unbind = previewFramePrimitive.slots.view.bind(container, part);
  try {
    mock.timers.tick(15_000);
    assert.equal(preview.get().phase, "unconfirmed");
    assert.equal(previewFramePrimitive.slots.view.attrs(preview.get(), part).hidden, undefined);
    load();
    assert.equal(preview.get().phase, "ready");
    assert.equal(preview.get().status, "");
  } finally {
    unbind();
    preview.destroy();
  }
});

test("an unavailable tool resource is already blocked in the initial render", () => {
  const tool = toolFramePrimitive({});
  try {
    assert.equal(tool.get().phase, "blocked");
    assert.match(tool.get().status, /no app/i);
  } finally {
    tool.destroy();
  }
});
test("frames refuse other schemes, credentials and the page's own origin", () => {
  assert.equal(frameBlock("https://preview.example.dev/app", PAGE), undefined);
  assert.equal(frameBlock("HTTPS://preview.example.dev", PAGE), undefined);
  assert.equal(frameBlock("http://localhost:5173", PAGE), undefined);
  assert.equal(frameBlock("//preview.example.dev", PAGE), undefined);
  assert.equal(frameBlock(`${PAGE}/other`, PAGE), "same-origin");
  assert.equal(frameBlock("/relative", PAGE), "same-origin");
  for (const url of [
    "javascript:alert(1)",
    " javascript:alert(1)",
    "data:text/html,hi",
    "file:///etc/passwd",
    "blob:https://x/1",
    "about:srcdoc",
    "https://user:pass@preview.example.dev",
  ]) {
    assert.equal(frameBlock(url, PAGE), "scheme", url);
  }
  assert.equal(webUrl("https://xn--80ak6aa92e.com/path")?.hostname, "xn--80ak6aa92e.com");
  assert.equal(webUrl("https://аррӏе.com")?.hostname, "xn--80ak6aa92e.com");
});

test("the policy is MCP Apps' restrictive default without declared origins", () => {
  assert.equal(
    sandboxPolicy(undefined),
    "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
      "font-src 'self'; media-src 'self' data:; connect-src 'none'; frame-src 'none'; base-uri 'self'; " +
      "object-src 'none'; form-action 'none'",
  );
});

test("the policy keeps only origins, so a declared value can't add a directive or a keyword", () => {
  const policy = sandboxPolicy({
    resourceDomains: [
      "https://cdn.example.com",
      "https://*.example.org",
      "https://cdn.example.com",
      "https://a.com; script-src *",
      "'unsafe-eval'",
      "*",
      "javascript:alert(1)",
      "data:",
      "blob:",
      "https://a.com/path",
      'https://a.com"><script>',
      "https://a.com&quot;",
      "wss://socket.example.com",
      42,
    ],
    connectDomains: ["wss://socket.example.com", "https://api.example.com"],
    frameDomains: "https://not-an-array.com",
  });
  assert.match(
    policy,
    /script-src 'self' 'unsafe-inline' https:\/\/cdn\.example\.com https:\/\/\*\.example\.org;/,
  );
  assert.match(policy, /connect-src wss:\/\/socket\.example\.com https:\/\/api\.example\.com;/);
  assert.match(policy, /frame-src 'none'/);
  assert.doesNotMatch(policy, /unsafe-eval|javascript|blob|\/path|"|&|script-src \*/);
});

test("the policy leads the HTML, so no comment or markup of its own can push it out of the head", () => {
  const lead = /^<!doctype html><meta http-equiv="Content-Security-Policy" content="[^"]+">/;
  for (const html of [
    "<p>hi</p>",
    "<!--><!doctype html><script>x</script>--><!doctype html>",
    "<!---><script>x</script>",
    "<!-- a --!><script>x</script>",
    "\uFEFF<!DOCTYPE html><html>",
  ]) {
    const out = withPolicy(html, undefined);
    assert.match(out, lead, html);
    assert.ok(out.endsWith(html));
  }
});

test("an equal source loads nothing again", () => {
  const html = { kind: "html", html: "<p>", csp: { connectDomains: ["https://a.com"] } };
  assert.ok(sameSource(html, { ...html, csp: { connectDomains: ["https://a.com"] } }));
  assert.ok(!sameSource(html, { ...html, html: "<p>2" }));
  assert.ok(!sameSource(html, { kind: "url", url: "https://a.com" }));
  assert.ok(sameSource({ kind: "url", url: "https://a.com" }, { kind: "url", url: "https://a.com" }));
});

test("HTML gets its sandbox, policy and source before the frame joins the page, and never same-origin", () => {
  const { container, frames } = fakeContainer();
  mountFrame(container, { kind: "html", html: "<p>hi</p>" }, "Preview", recorder().handlers);
  const [frame] = frames;
  assert.equal(frame.attrs.sandbox, "allow-scripts allow-forms");
  assert.equal(frame.attrs.csp, sandboxPolicy(undefined));
  assert.equal(frame.title, "Preview");
  assert.equal(frame.referrerPolicy, "no-referrer");
  assert.match(frame._srcdoc, /^<!doctype html><meta http-equiv="Content-Security-Policy"/);
  assert.deepEqual(frame.writes, ["sandbox", "csp", "srcdoc", "append"]);
});

test("a URL keeps its own origin, and no sandbox lets the frame navigate the page or escape", () => {
  const { container, frames } = fakeContainer();
  mountFrame(container, { kind: "url", url: "https://preview.example.dev" }, "Preview", recorder().handlers);
  mountFrame(container, { kind: "proxy", proxy: "https://sandbox.example.net/p", html: "" }, "App", {});
  assert.equal(frames[0].attrs.sandbox, "allow-scripts allow-same-origin allow-forms allow-popups");
  assert.equal(frames[0].attrs.csp, undefined);
  assert.deepEqual(frames[0].writes, ["sandbox", "src", "append"]);
  for (const frame of frames) {
    assert.doesNotMatch(
      frame.attrs.sandbox,
      /allow-top-navigation|allow-popups-to-escape-sandbox|allow-modals/,
    );
  }
});

test("messages count only from the frame's own window, with an opaque origin, as JSON-RPC objects", () => {
  const { container, send } = fakeContainer();
  const { events, handlers } = recorder();
  mountFrame(container, { kind: "html", html: "" }, "App", handlers);
  const message = { jsonrpc: "2.0", method: "ping", id: 1 };
  send(message, { source: {} });
  send(message, { origin: PAGE });
  send(message, { origin: "https://evil.example" });
  for (const data of ["ping", null, [message], { method: "ping" }, { jsonrpc: "1.0", method: "ping" }])
    send(data);
  send({ jsonrpc: "2.0", method: "ui/notifications/sandbox-proxy-ready" });
  assert.equal(events.messages.length, 0);
  send(message);
  assert.deepEqual(events.messages, [message]);
});

test("any load after the first cuts the frame off, whether or not it spoke", () => {
  const { container, content, send, load } = fakeContainer();
  const { events, handlers } = recorder();
  const frame = mountFrame(container, { kind: "html", html: "" }, "App", handlers);
  load();
  frame.post({ jsonrpc: "2.0", method: "a" });
  load();
  assert.equal(events.loads, 1);
  assert.equal(events.navigations, 1);
  frame.post({ jsonrpc: "2.0", method: "b" });
  send({ jsonrpc: "2.0", method: "c" });
  assert.deepEqual(
    content.posted.map(({ message }) => message.method),
    ["a"],
  );
  assert.equal(events.messages.length, 0);
});

test("a page's own navigations are its business", () => {
  const { container, load } = fakeContainer();
  const { events, handlers } = recorder();
  mountFrame(container, { kind: "url", url: "https://preview.example.dev" }, "Preview", handlers);
  load();
  load();
  assert.equal(events.navigations, 0);
});

test("a destroyed frame leaves, and neither hears nor posts", () => {
  const { container, content, frames, send } = fakeContainer();
  const { events, handlers } = recorder();
  const frame = mountFrame(container, { kind: "html", html: "" }, "App", handlers);
  frame.destroy();
  send({ jsonrpc: "2.0", method: "ping", id: 1 });
  frame.post({ jsonrpc: "2.0", method: "a" });
  assert.equal(events.messages.length, 0);
  assert.equal(content.posted.length, 0);
  assert.ok(frames[0].removed);
});

test("through a proxy, only the proxy's origin is heard and posted to, and sandbox messages stay between them", () => {
  const { container, content, frames, send } = fakeContainer();
  const { events, handlers } = recorder();
  mountFrame(
    container,
    { kind: "proxy", proxy: "https://sandbox.example.net/proxy.html", html: "<p>view</p>" },
    "App",
    handlers,
  );
  assert.equal(frames[0]._src, "https://sandbox.example.net/proxy.html");
  assert.equal(frames[0].attrs.sandbox, "allow-scripts allow-same-origin");
  assert.equal(frames[0].attrs.allow, undefined);
  send({ jsonrpc: "2.0", method: "ui/notifications/sandbox-proxy-ready" });
  assert.equal(content.posted.length, 0, "an opaque origin isn't the proxy");
  const proxy = { origin: "https://sandbox.example.net" };
  send({ jsonrpc: "2.0", method: "ui/notifications/sandbox-proxy-ready" }, proxy);
  assert.equal(content.posted.length, 1);
  const [{ message, origin }] = content.posted;
  assert.equal(origin, "https://sandbox.example.net");
  assert.equal(message.method, "ui/notifications/sandbox-resource-ready");
  assert.match(
    message.params.html,
    /^<!doctype html><meta http-equiv="Content-Security-Policy"[^>]+><p>view<\/p>$/,
  );
  send({ jsonrpc: "2.0", method: "ui/notifications/sandbox-resource-ready" }, proxy);
  assert.equal(events.messages.length, 0);
});

const host = (overrides = {}) => {
  const posted = [];
  const asked = [];
  const app = createAppHost({
    post: (message) => posted.push(message),
    capabilities: () => ({ tools: true, messages: true }),
    hostContext: () => ({ theme: "dark" }),
    handle: async (request) => {
      asked.push(request);
      return { content: [] };
    },
    onInitialized: () => {},
    onSize: () => {},
    displayMode: async () => "inline",
    ...overrides,
  });
  const request = (id, method, params) => app.receive({ jsonrpc: "2.0", id, method, params });
  const start = () => {
    request(0, "ui/initialize", {});
    app.receive({ jsonrpc: "2.0", method: "ui/notifications/initialized" });
  };
  return { app, posted, asked, request, start };
};

const settle = () => new Promise((resolve) => setTimeout(resolve));

test("initialize answers with the spec version, the host's context and what it can carry out", () => {
  const { posted, request } = host({ capabilities: () => ({ tools: false, messages: true }) });
  request(7, "ui/initialize", { protocolVersion: "2026-01-26" });
  assert.equal(posted[0].id, 7);
  assert.equal(posted[0].result.protocolVersion, "2026-01-26");
  assert.deepEqual(posted[0].result.hostContext, { theme: "dark" });
  assert.deepEqual(posted[0].result.hostCapabilities, { openLinks: {} });
});

test("a display mode request is answered with the mode the host took", async () => {
  const asked = [];
  const { posted, request, start } = host({
    displayMode: async (mode) => {
      asked.push(mode);
      return mode === "fullscreen" ? "fullscreen" : "inline";
    },
  });
  start();
  request(1, "ui/request-display-mode", { mode: "fullscreen" });
  request(2, "ui/request-display-mode", { mode: "pip" });
  await settle();
  assert.deepEqual(asked, ["fullscreen", "pip"]);
  assert.deepEqual(
    posted.filter((message) => message.id === 1 || message.id === 2).map((message) => message.result),
    [{ mode: "fullscreen" }, { mode: "inline" }],
  );
});

test("requests before initialize, unknown methods and ones the host can't carry out are refused", async () => {
  const { posted, asked, request } = host({ capabilities: () => ({ tools: false, messages: false }) });
  request(1, "tools/call", { name: "a" });
  request(2, "ui/initialize", {});
  request(3, "tools/call", { name: "a" });
  request(4, "ui/message", { role: "user", content: { type: "text", text: "hi" } });
  request(5, "resources/read", { uri: "ui://x" });
  request(6, "sampling/createMessage", {});
  await settle();
  assert.equal(asked.length, 0);
  assert.deepEqual(
    posted.filter((message) => message.error).map((message) => [message.id, message.error.code]),
    [
      [1, -32601],
      [3, -32601],
      [4, -32601],
      [5, -32601],
      [6, -32601],
    ],
  );
});

test("malformed requests are refused before anyone is asked", async () => {
  const { posted, asked, request } = host();
  request(0, "ui/initialize", {});
  request(1, "tools/call", {});
  request(2, "tools/call", { name: "a", arguments: [1] });
  request(3, "ui/message", { role: "assistant", content: { type: "text", text: "hi" } });
  request(4, "ui/message", { role: "user", content: { type: "image", data: "" } });
  request(5, "ui/open-link", { url: "javascript:alert(1)" });
  request(6, "ui/open-link", { url: "data:text/html,x" });
  request(7, "ui/open-link", { url: "https://user@bank.example.com" });
  request(8, "ui/message", { role: "user", content: { type: "text", text: "a".repeat(1001) } });
  request(9, "tools/call", { name: "a", arguments: { note: "b".repeat(1000) } });
  request(10, "tools/call", { name: "a", arguments: { big: 1n } });
  await settle();
  assert.equal(asked.length, 0);
  assert.deepEqual(
    posted.filter((message) => message.error).map((message) => message.error.code),
    Array(10).fill(-32602),
  );
});

test("a denial and a failure answer with errors, and an approval with the result", async () => {
  let answer;
  const { posted, request } = host({ handle: (request) => answer(request) });
  request(0, "ui/initialize", {});
  answer = () => Promise.reject(new FrameRequestError(-32000, "Denied by the user"));
  request(1, "tools/call", { name: "refresh", arguments: { city: "Paris" } });
  answer = () => Promise.reject(new Error("Server down"));
  request(2, "tools/call", { name: "refresh" });
  answer = (asked) => Promise.resolve({ content: [{ type: "text", text: asked.name }] });
  request(3, "tools/call", { name: "refresh" });
  answer = (asked) => Promise.resolve(asked.text === "one\ntwo" ? undefined : "wrong");
  request(4, "ui/message", {
    role: "user",
    content: [
      { type: "text", text: "one" },
      { type: "text", text: "two" },
    ],
  });
  await settle();
  assert.deepEqual(
    posted.slice(1).map(({ id, result, error }) => [id, error ?? result]),
    [
      [1, { code: -32000, message: "Denied by the user" }],
      [2, { code: -32603, message: "Server down" }],
      [3, { content: [{ type: "text", text: "refresh" }] }],
      [4, {}],
    ],
  );
});

test("nothing reaches the view before it's initialized, and initialized counts only after initialize", () => {
  let initialized = 0;
  const { app, posted, request } = host({ onInitialized: () => initialized++ });
  app.receive({ jsonrpc: "2.0", method: "ui/notifications/initialized" });
  app.notify("ui/notifications/tool-input", { arguments: {} });
  assert.equal(initialized, 0);
  assert.equal(posted.length, 0);
  request(1, "ui/initialize", {});
  app.receive({ jsonrpc: "2.0", method: "ui/notifications/initialized" });
  app.receive({ jsonrpc: "2.0", method: "ui/notifications/initialized" });
  app.notify("ui/notifications/tool-input", { arguments: {} });
  assert.equal(initialized, 1);
  assert.equal(posted.at(-1).method, "ui/notifications/tool-input");
});

test("sizes must be numbers, ids strings or numbers, and answers to the host are dropped", () => {
  const sizes = [];
  const { app, posted, start } = host({ onSize: (height) => sizes.push(height) });
  start();
  for (const height of [-1, Number.NaN, "300", Number.POSITIVE_INFINITY, 240.2]) {
    app.receive({ jsonrpc: "2.0", method: "ui/notifications/size-changed", params: { height } });
  }
  assert.deepEqual(sizes, [241]);
  const count = posted.length;
  app.receive({ jsonrpc: "2.0", id: { evil: true }, method: "ping" });
  app.receive({ jsonrpc: "2.0", id: Number.NaN, method: "ping" });
  app.receive({ jsonrpc: "2.0", id: "teardown", result: {} });
  assert.equal(posted.length, count);
});

test("a link reads in its normalized form, so a person sees the host it opens", async () => {
  const { asked, request } = host();
  request(0, "ui/initialize", {});
  request(1, "ui/open-link", { url: "HTTPS://аррӏе.com/sign-in" });
  await settle();
  assert.deepEqual(asked, [{ kind: "link", url: "https://xn--80ak6aa92e.com/sign-in" }]);
});

test("after teardown nothing reaches the view, an answer still on its way included", async () => {
  let finish;
  const { app, posted, request, start } = host({
    handle: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  start();
  request(1, "tools/call", { name: "refresh" });
  app.teardown("closed");
  const count = posted.length;
  assert.equal(posted.at(-1).method, "ui/resource-teardown");
  finish({ content: [] });
  app.notify("ui/notifications/tool-result", {});
  await settle();
  assert.equal(posted.length, count);
});

const frame = (options = {}) => {
  const toolCalls = [];
  const posted = [];
  const tool = toolFramePrimitive({
    label: "Weather",
    onToolCall: (call, details) => {
      toolCalls.push({ call, source: details.source });
      return { content: [{ type: "text", text: "18°C" }] };
    },
    ...options,
  });
  const app = tool.api.connect((message) => posted.push(message));
  app.receive({ jsonrpc: "2.0", id: 0, method: "ui/initialize", params: {} });
  app.receive({ jsonrpc: "2.0", method: "ui/notifications/initialized" });
  const call = (id, name = "refresh", args = { city: "Paris" }) =>
    app.receive({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
  const confirmation = () => tool.api.approvalState(tool.get());
  const decision = () => ({ approvalId: tool.get().approval.approvalId, generation: 0 });
  const answers = () =>
    posted.filter((message) => message.id !== 0 && ("result" in message || "error" in message));
  return { tool, app, call, confirmation, decision, answers, toolCalls };
};

test("a view's requests wait for a person one at a time, in order, and a denial calls nothing", async () => {
  const { call, confirmation, decision, answers, toolCalls } = frame();
  call(1, "refresh", { city: "Paris" });
  call(2, "refresh", { city: "Rome" });
  await settle();
  assert.equal(confirmation().label, 'Allow Weather to run `refresh` with `{"city":"Paris"}`?');
  assert.equal(confirmation().approveLabel, "Run");
  confirmation().onDeny(decision(), { source: "mouse" });
  await settle();
  assert.deepEqual(answers()[0], {
    jsonrpc: "2.0",
    id: 1,
    error: { code: -32000, message: "Denied by the user" },
  });
  assert.equal(confirmation().label, 'Allow Weather to run `refresh` with `{"city":"Rome"}`?');
  assert.deepEqual(toolCalls, []);
});

test("an approval calls the host with who decided, and a stale or hasty one does nothing", async () => {
  const { tool, call, confirmation, decision, answers, toolCalls } = frame();
  call(1);
  await settle();
  const first = decision();
  confirmation().onApprove({ approvalId: "tool-frame-0", generation: 0 }, { source: "agent" });
  assert.equal(tool.get().approval.state, "requested");
  call(2);
  confirmation().onApprove(first, { source: "keyboard" });
  await settle();
  assert.deepEqual(toolCalls, [
    { call: { name: "refresh", arguments: { city: "Paris" } }, source: "keyboard" },
  ]);
  assert.deepEqual(answers()[0].result, { content: [{ type: "text", text: "18°C" }] });
  // The request lined up behind it can't be approved by the same double press.
  await assert.rejects(confirmation().onApprove(decision(), { source: "keyboard" }));
  assert.equal(toolCalls.length, 1);
});

test("a view that navigates away gets its waiting requests denied and is refused", async () => {
  const { tool, call, answers } = frame();
  call(1);
  call(2);
  await settle();
  tool.api.disconnect("navigated");
  await settle();
  assert.equal(tool.get().approval, undefined);
  assert.equal(tool.get().phase, "blocked");
  assert.equal(answers().length, 0, "nothing reaches a view that's gone");
});

test("a view can't flood a person with requests", async () => {
  const { call, answers } = frame();
  for (let id = 1; id <= 12; id++) call(id);
  await settle();
  assert.deepEqual(
    answers().map((message) => message.error?.message),
    ["Too many requests waiting"],
  );
});

test("an approved link opens with no way back to the page, and requests show their invisible characters", async () => {
  const opened = [];
  globalThis.window = { open: (...args) => opened.push(args) };
  const { app, confirmation, decision } = frame({ onMessage: () => {} });
  app.receive({ jsonrpc: "2.0", id: 1, method: "ui/open-link", params: { url: "https://example.com/docs" } });
  await settle();
  confirmation().onApprove(decision(), { source: "mouse" });
  await settle();
  assert.deepEqual(opened, [["https://example.com/docs", "_blank", "noopener,noreferrer"]]);
  app.receive({
    jsonrpc: "2.0",
    id: 2,
    method: "ui/message",
    params: { role: "user", content: { type: "text", text: "Pay \u202Egnp.exe` now" } },
  });
  await settle();
  assert.equal(confirmation().label, "Allow Weather to send “Pay \\u{202e}gnp.exe' now”?");
  delete globalThis.window;
});
