import type { SubagentPanelItem } from "@kind-ui/agent-ui/core";

export const items: SubagentPanelItem[] = [
  {
    id: "review",
    title: "Review retry logic",
    status: "running",
    model: "GPT-5",
    effort: "High",
    workspace: "review/retry",
    progress: "Checking whether cancelled requests retry.",
  },
  {
    id: "tests",
    title: "Run retry tests",
    status: "complete",
    durationSeconds: 14,
    result: "All 12 tests passed.",
  },
  { id: "docs", title: "Review usage examples", status: "pending" },
];
