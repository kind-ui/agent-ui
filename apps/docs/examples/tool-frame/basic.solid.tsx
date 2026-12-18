import { ToolFrame } from "@/components/ui/solid/tool-frame";
import { call, callTool, resource } from "./view";

export default function ToolFrameExample() {
  return <ToolFrame label="Forecast" resource={resource} call={call} onToolCall={callTool} class="w-full" />;
}
