import { ToolFrame } from "../components/ui/solid/tool-frame.js";

export default function ToolFrameItem() {
  return (
    <ToolFrame
      label="Weather"
      resource={{ uri: "ui://weather/forecast", mimeType: "text/html;profile=mcp-app", text: "<p>21°C</p>" }}
    />
  );
}
