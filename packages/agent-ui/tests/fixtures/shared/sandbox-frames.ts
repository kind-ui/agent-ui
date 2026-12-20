import type { ToolCall } from "@kind-ui/agent-ui";
import type { ToolFrameResource, ToolFrameToolCall } from "@kind-ui/agent-ui/core";

/** Generated HTML that reports what its sandbox let it do. */
export const PREVIEW_HTML = `<!doctype html><html><body style="margin:0;padding:16px;font:14px system-ui">
<h1 style="font-size:18px;margin:0 0 8px">Hello from the preview</h1><p id="checks"></p><script>
const checks = [];
const show = () => { document.getElementById("checks").textContent = checks.join(", "); };
document.addEventListener("securitypolicyviolation", (event) => { checks.push("csp " + event.effectiveDirective); show(); });
try { parent.document.title; checks.push("parent readable"); } catch { checks.push("parent blocked"); }
try { localStorage.length; checks.push("storage readable"); } catch { checks.push("storage blocked"); }
show();
fetch("https://example.com/").catch(() => {});
</script></body></html>`;

/**
 * A minimal MCP Apps view, written to the spec without its SDK: it initializes, reports its size, logs every
 * notification and answer into #log, and has buttons that ask for a tool call, a message and a link, or navigate away.
 */
const VIEW_HTML = `<!doctype html><html><body style="margin:0;padding:12px;font:13px system-ui">
<strong>Weather</strong> <button id="tool">Refresh</button> <button id="message">Ask</button>
<button id="link">Docs</button> <button id="leave">Leave</button><pre id="log" style="white-space:pre-wrap"></pre><script>
let next = 0;
const pending = new Map();
const log = (line) => { document.getElementById("log").textContent += line + "\\n"; };
document.addEventListener("securitypolicyviolation", (event) => log("csp " + event.effectiveDirective));
const request = (method, params) => new Promise((resolve) => {
  const id = ++next;
  pending.set(id, resolve);
  parent.postMessage({ jsonrpc: "2.0", id, method, params }, "*");
});
const notify = (method, params) => parent.postMessage({ jsonrpc: "2.0", method, params }, "*");
addEventListener("message", (event) => {
  if (event.source !== parent) return;
  const message = event.data;
  if (message.id !== undefined && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  } else if (message.method) {
    log(message.method.replace("ui/notifications/", "") + " " + JSON.stringify(message.params));
  }
});
const answer = (name) => (message) =>
  log(name + " " + (message.error ? "error " + message.error.code : JSON.stringify(message.result)));
(async () => {
  const started = await request("ui/initialize", {
    protocolVersion: "2026-01-26",
    appCapabilities: {},
    appInfo: { name: "weather", version: "1" },
  });
  log("theme " + started.result.hostContext.theme);
  notify("ui/notifications/initialized", {});
  notify("ui/notifications/size-changed", { width: 320, height: 240 });
  try { parent.document.title; log("parent readable"); } catch { log("parent blocked"); }
  fetch("https://example.com/").catch(() => {});
})();
document.getElementById("tool").onclick = () =>
  request("tools/call", { name: "refresh", arguments: { city: "Paris" } }).then(answer("tool"));
document.getElementById("message").onclick = () =>
  request("ui/message", { role: "user", content: { type: "text", text: "Will it rain?" } }).then(answer("message"));
document.getElementById("link").onclick = () =>
  request("ui/open-link", { url: "https://example.com/docs" }).then(answer("link"));
document.getElementById("leave").onclick = () => { location.href = "about:blank"; };
</script></body></html>`;

export const viewResource: ToolFrameResource = {
  uri: "ui://weather/forecast",
  mimeType: "text/html;profile=mcp-app",
  text: VIEW_HTML,
};

export const invalidResource: ToolFrameResource = { ...viewResource, mimeType: "text/html" };

export const forecastCall: ToolCall = {
  toolCallId: "call-1",
  name: "forecast",
  dynamic: false,
  input: { state: "ready", value: { city: "Lisbon" } },
  output: {
    state: "available",
    value: { content: [{ type: "text", text: "21°C" }], structuredContent: { temp: 21 } },
  },
};

export type FrameHost = { toolCalls: ToolFrameToolCall[]; messages: string[] };

/** Records what the view asked for once it was approved, and answers each tool call. */
export function frameHost() {
  const host: FrameHost = { toolCalls: [], messages: [] };
  return {
    host,
    onToolCall: (call: ToolFrameToolCall) => {
      host.toolCalls.push(call);
      return { content: [{ type: "text", text: "18°C" }] };
    },
    onMessage: (text: string) => {
      host.messages.push(text);
    },
  };
}
