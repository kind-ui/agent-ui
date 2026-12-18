import type { ToolCall } from "@kind-ui/agent-ui";
import type { ToolFrameResource } from "@kind-ui/agent-ui/core";

// An MCP Apps view, written to the spec without its SDK: it shows the forecast the tool returned, and Refresh asks
// the host to call the tool again.
const html = `<!doctype html>
<html>
  <body style="margin:0;padding:16px;font-family:system-ui;color:#1c1917;background:#f5f5f4">
    <p id="city" style="margin:0;color:#57534e">Loading…</p>
    <p id="temp" style="margin:.25rem 0 .75rem;font-size:2rem;font-weight:600"></p>
    <button id="refresh">Refresh</button>
    <script>
      let next = 0;
      const pending = new Map();
      const send = (message) => parent.postMessage({ jsonrpc: "2.0", ...message }, "*");
      const request = (method, params) =>
        new Promise((resolve) => { pending.set(++next, resolve); send({ id: next, method, params }); });
      const show = (result) => {
        const { city, temp } = result.structuredContent;
        document.getElementById("city").textContent = city;
        document.getElementById("temp").textContent = temp + "°C";
      };
      addEventListener("message", ({ source, data }) => {
        if (source !== parent) return;
        if (pending.has(data.id)) return pending.get(data.id)(data);
        if (data.method === "ui/notifications/tool-result") show(data.params);
      });
      request("ui/initialize", { protocolVersion: "2026-01-26", appCapabilities: {}, appInfo: { name: "forecast", version: "1" } })
        .then(() => {
          send({ method: "ui/notifications/initialized", params: {} });
          send({ method: "ui/notifications/size-changed", params: { height: document.body.scrollHeight } });
        });
      document.getElementById("refresh").onclick = () =>
        request("tools/call", { name: "forecast", arguments: { city: "Lisbon" } })
          .then(({ result }) => result && show(result));
    </script>
  </body>
</html>`;

export const resource: ToolFrameResource = {
  uri: "ui://weather/forecast",
  mimeType: "text/html;profile=mcp-app",
  text: html,
};

const forecast = (temp: number) => ({
  content: [{ type: "text", text: `Lisbon, ${temp}°C` }],
  structuredContent: { city: "Lisbon", temp },
});

export const call: ToolCall = {
  toolCallId: "call-1",
  name: "forecast",
  dynamic: false,
  input: { state: "ready", value: { city: "Lisbon" } },
  output: { state: "available", value: forecast(21) },
};

// Your MCP client's `callTool`, once a person approved the view's request.
export const callTool = async () => forecast(18 + Math.round(Math.random() * 6));
