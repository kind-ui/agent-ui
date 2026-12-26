import type { StepStatus } from "../../../types/step.js";
import type { AgentExtra, AgentSubagent } from "./index.js";
import { defined, field, type Loose, list, text } from "./read.js";

// Codex tools that start a subagent's work; `closeAgent` ends it.
const STARTS = new Set<unknown>(["spawnAgent", "sendInput", "followupTask", "resumeAgent"]);
const TURN_STATUS = new Map<unknown, StepStatus>([
  ["inProgress", "running"],
  ["completed", "complete"],
  ["failed", "error"],
  ["interrupted", "cancelled"],
]);
const ACTIVITY_STATUS = new Map<unknown, StepStatus>([
  ["started", "running"],
  ["completed", "complete"],
  ["interrupted", "cancelled"],
]);

/**
 * Reads a Codex agent's subagent notifications (`@ai-sdk/harness-codex` with `subAgents`) into a `data-subagent` part
 * per subagent thread: its task, name, status and, with `forwardSubagentText`, what it wrote.
 */
export function codex(): AgentExtra {
  const subagents = new Map<string, AgentSubagent>();
  // A change's `undefined` fields keep what the subagent had.
  const update = (id: string, change: Loose<AgentSubagent>) => {
    const subagent = { ...(subagents.get(id) ?? { id }), ...defined<Partial<AgentSubagent>>(change) };
    subagents.set(id, subagent);
    return { type: "data-subagent" as const, id, data: subagent };
  };

  return (value) => {
    const method = field(value, "method");
    const params = field(value, "params");
    const threadId = text(field(params, "threadId"));
    const item = field(params, "item");
    if (
      (method === "item/started" || method === "item/completed") &&
      field(item, "type") === "collabAgentToolCall"
    ) {
      const tool = field(item, "tool");
      const status = field(item, "status");
      const change: Loose<AgentSubagent> | undefined = STARTS.has(tool)
        ? {
            label: text(field(item, "prompt")),
            status: status === "failed" ? "error" : status === "interrupted" ? "cancelled" : "running",
          }
        : tool === "closeAgent" && method === "item/completed" && status === "completed"
          ? { status: "complete" }
          : undefined;
      if (!change) return [];
      return list(field(item, "receiverThreadIds")).flatMap((id) =>
        typeof id === "string" ? [update(id, change)] : [],
      );
    }
    if (
      (method === "item/started" || method === "item/completed") &&
      field(item, "type") === "subAgentActivity"
    ) {
      const id = text(field(item, "agentThreadId"));
      if (id === undefined) return [];
      return [
        update(id, {
          agentName: text(field(item, "agentPath"))?.split("/").pop() || undefined,
          status: ACTIVITY_STATUS.get(field(item, "kind")),
        }),
      ];
    }
    if (threadId === undefined) return [];
    if (method === "turn/started" || method === "turn/completed") {
      const turn = field(params, "turn");
      const status = TURN_STATUS.get(field(turn, "status"));
      if (status === undefined) return [];
      return [update(threadId, { status, error: text(field(field(turn, "error"), "message")) })];
    }
    const delta = text(field(params, "delta"));
    if (method === "item/agentMessage/delta" && delta !== undefined)
      return [update(threadId, { result: (subagents.get(threadId)?.result ?? "") + delta })];
    return [];
  };
}
