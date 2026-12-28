import type { ContextWindowOption, EffortLevel, ModelOption, SettingsEntry } from "@kind-ui/agent-ui";
import { logos } from "./model-logos.js";

const logoUrl = (markup: string) => `data:image/svg+xml,${encodeURIComponent(markup)}`;

// Claude's icons are the model marks Model Control infers; Terra's is the host's own.
export const models: ModelOption[] = [
  { id: "opus", name: "Claude Opus 5.5", group: "Anthropic" },
  { id: "haiku", name: "Claude Haiku 5.5", group: "Anthropic", efforts: [], contextWindows: ["200k"] },
  {
    id: "terra",
    name: "GPT-6.1 Terra",
    group: "OpenAI",
    icon: logoUrl(logos.openai),
    efforts: ["low", "medium"],
  },
];

/** `models`, and two behind "More models". */
export const moreModels: ModelOption[] = [
  ...models,
  { id: "sol", name: "GPT-5.6 Sol", group: "OpenAI", more: true },
  { id: "gemini", name: "Gemini 4 Argon", group: "Google", more: true },
];

export const contextWindows: ContextWindowOption[] = [
  { value: "200k", label: "200K" },
  { value: "1m", label: "1M" },
];

export const levels: EffortLevel[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "xhigh", label: "Extra High" },
  { value: "max", label: "Max" },
];

export const settings: SettingsEntry<string>[] = [{ type: "toggle", id: "fast", label: "Fast mode" }];

export const managedSettings = {
  levels,
  contextWindows: [
    { value: "200k", label: "200K" },
    { value: "1m", label: "1M", disabled: true, disabledReason: "Requires a higher tier" },
  ],
  settings: [
    { type: "toggle", id: "fast", label: "Fast mode", lockedReason: "Required by policy" },
  ] satisfies SettingsEntry<string>[],
  defaultValues: { fast: true },
  defaultEffort: "medium",
  effortDisplayLabel: "From prompt",
  lockedRows: { effort: "Fixed for this turn" },
  note: "Set by your organization",
};

export const modelActions = [{ id: "manage", label: "Manage models" }];

export function controlHost() {
  const changes: { component: string; value: unknown; reason: string; source?: string }[] = [];
  const record = (component: string) => (value: unknown, details: { reason: string; source?: string }) =>
    changes.push({ component, value, reason: details.reason, source: details.source });
  return { host: { changes }, record };
}
