"use client";
import { ToolFrame } from "@/components/ui/tool-frame";
import { call, callTool, resource } from "./view";

export default function ToolFrameExample() {
  return (
    <ToolFrame label="Forecast" resource={resource} call={call} onToolCall={callTool} className="w-full" />
  );
}
