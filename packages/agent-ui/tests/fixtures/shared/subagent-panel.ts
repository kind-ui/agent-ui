import type { SubagentPanelItem } from "@kind-ui/agent-ui/core";

export const panelItems: SubagentPanelItem[] = Array.from({ length: 500 }, (_, index) => ({
  id: `agent-${index}`,
  title: `Agent ${index + 1}`,
  status: index === 0 ? "running" : "complete",
  ...(index === 0
    ? { model: "GPT-5", workspace: "review/retry", progress: "Checking retry logic" }
    : { durationSeconds: 12, result: "No issues found" }),
}));
