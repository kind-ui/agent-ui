import type { AgentDataChunk, AgentExtra, AgentSubagent } from "./index.js";
import { count, defined, field, type Loose, list, text } from "./read.js";

/**
 * Reads a Claude Code agent's task and system events (`@ai-sdk/harness-claude-code`): task progress becomes
 * `data-subagent`, keyed by the tool call that started the task when there is one, the permission mode `data-mode`,
 * and tasks killed as the query ends cancel their subagent.
 */
export function claudeCode(): AgentExtra {
  const subagents = new Map<string, AgentSubagent>();
  const ids = new Map<string, string>();
  const update = (id: string, change: Loose<AgentSubagent>): AgentDataChunk => {
    const subagent = { ...(subagents.get(id) ?? { id }), ...defined<Partial<AgentSubagent>>(change) };
    subagents.set(id, subagent);
    return { type: "data-subagent", id, data: subagent };
  };

  return (value) => {
    if (field(value, "type") !== "system") return [];
    const subtype = field(value, "subtype");
    if (subtype === "init" || subtype === "status") {
      const mode = text(field(value, "permissionMode"));
      return mode === undefined ? [] : [{ type: "data-mode", id: "mode", data: { mode } }];
    }
    if (subtype === "task_progress") {
      const taskId = text(field(value, "task_id"));
      const label = text(field(value, "description"));
      if (taskId === undefined || label === undefined) return [];
      const id = text(field(value, "tool_use_id")) ?? taskId;
      ids.set(taskId, id);
      const ms = count(field(field(value, "usage"), "duration_ms"));
      return [
        update(id, {
          label,
          agentName: text(field(value, "subagent_type")),
          durationSeconds: ms === undefined ? undefined : ms / 1000,
          result: text(field(value, "summary")),
        }),
      ];
    }
    if (subtype === "background_tasks_killed") {
      return list(field(value, "tasks")).flatMap((task) => {
        const taskId = text(field(task, "task_id"));
        if (taskId === undefined) return [];
        return [
          update(ids.get(taskId) ?? taskId, {
            label: text(field(task, "description")),
            agentName: text(field(task, "subagent_type")),
            status: "cancelled",
          }),
        ];
      });
    }
    return [];
  };
}
