import type { PlanItem } from "../../../types/records.js";
import type { StepStatus } from "../../../types/step.js";
import type { AgentDataChunk, AgentExtra, AgentTerminal, AgentUsage } from "./index.js";
import { count, defined, field, list, text } from "./read.js";

const PLAN_STATUS = new Map<unknown, PlanItem["status"]>([
  ["pending", "pending"],
  ["in_progress", "running"],
  ["completed", "complete"],
]);
const TOOL_STATUS = new Map<unknown, StepStatus>([
  ["pending", "pending"],
  ["in_progress", "running"],
  ["completed", "complete"],
  ["failed", "error"],
]);

/** A plan's entries in their order, or nothing when one isn't a plan entry. */
function planItems(entries: unknown): PlanItem[] | undefined {
  if (!Array.isArray(entries)) return undefined;
  const items: PlanItem[] = [];
  for (const [index, entry] of entries.entries()) {
    const title = text(field(entry, "content"));
    const status = PLAN_STATUS.get(field(entry, "status"));
    if (title === undefined || status === undefined) return undefined;
    items.push({ id: String(index), title, status });
  }
  return items;
}

/**
 * Reads an ACP agent's session updates (`@ai-sdk/harness-acp`): plans become `data-plan`, the context window, cost and
 * the session's tokens `data-usage`, and terminals `data-terminal` with their tool call's status.
 */
export function acp(): AgentExtra {
  const usage: AgentUsage = {};
  const terminals = new Map<string, { ids: string[]; title?: string | undefined; status: StepStatus }>();
  const plan = (id: string, items: PlanItem[]): AgentDataChunk[] => [
    { type: "data-plan", id, data: { items } },
  ];

  return (value) => {
    const update = field(value, "sessionUpdate");
    if (update === "plan") {
      const items = planItems(field(value, "entries"));
      return items ? plan("plan", items) : [];
    }
    if (update === "plan_update" || update === "plan_removed") {
      const removed = update === "plan_removed";
      const id = text(field(removed ? value : field(value, "plan"), "planId"));
      if (id === undefined) return [];
      if (removed) return plan(`plan:${id}`, []);
      const items =
        field(field(value, "plan"), "type") === "items" && planItems(field(field(value, "plan"), "entries"));
      return items ? plan(`plan:${id}`, items) : [];
    }
    if (update === "usage_update") {
      // `value` is an object here, since it named its update.
      const reading = value as { used?: unknown; size?: unknown };
      const used = count(reading.used);
      const size = count(reading.size);
      if (used === undefined || size === undefined) return [];
      usage.context = { used, size };
      const cost = field(value, "cost");
      const amount = count(field(cost, "amount"));
      const currency = text(field(cost, "currency"));
      if (amount !== undefined && currency !== undefined) usage.cost = { amount, currency };
      return [{ type: "data-usage", id: "usage", data: { ...usage } }];
    }
    if (update === "tool_call" || update === "tool_call_update") {
      const toolCallId = text(field(value, "toolCallId"));
      if (toolCallId === undefined) return [];
      const ids = list(field(value, "content")).flatMap((each) =>
        field(each, "type") === "terminal" && typeof field(each, "terminalId") === "string"
          ? [field(each, "terminalId") as string]
          : [],
      );
      const terminal =
        terminals.get(toolCallId) ?? (ids.length > 0 ? { ids: [], status: "pending" } : undefined);
      if (!terminal) return [];
      terminals.set(toolCallId, terminal);
      for (const id of ids) if (!terminal.ids.includes(id)) terminal.ids.push(id);
      terminal.title = text(field(value, "title")) ?? terminal.title;
      terminal.status = TOOL_STATUS.get(field(value, "status")) ?? terminal.status;
      return terminal.ids.map((terminalId) => ({
        type: "data-terminal",
        id: terminalId,
        data: defined<AgentTerminal>({
          terminalId,
          toolCallId,
          title: terminal.title,
          status: terminal.status,
        }),
      }));
    }
    // The prompt's response, as the turn ends: ACP reports the session's tokens so far.
    const tokens = field(value, "usage");
    const total = count(field(tokens, "totalTokens"));
    if (typeof field(value, "stopReason") !== "string" || total === undefined) return [];
    usage.tokens = defined({
      total,
      input: count(field(tokens, "inputTokens")),
      output: count(field(tokens, "outputTokens")),
      reasoning: count(field(tokens, "thoughtTokens")),
      cacheRead: count(field(tokens, "cachedReadTokens")),
      cacheWrite: count(field(tokens, "cachedWriteTokens")),
    });
    return [{ type: "data-usage", id: "usage", data: { ...usage } }];
  };
}
