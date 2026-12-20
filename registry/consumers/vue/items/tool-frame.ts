import { h } from "vue";
import { ToolFrame } from "../components/ui/vue/tool-frame.js";

export default () =>
  h(ToolFrame, {
    label: "Weather",
    resource: { uri: "ui://weather/forecast", mimeType: "text/html;profile=mcp-app", text: "<p>21°C</p>" },
  });
