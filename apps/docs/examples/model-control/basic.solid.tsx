import type { ContextWindowOption, EffortLevel, ModelOption, SettingsValues } from "@kind-ui/agent-ui";
import { createSignal } from "solid-js";
import { ModelControl } from "@/components/ui/solid/model-control";
import type { SettingsMenuSetting } from "@/components/ui/solid/settings-menu";

// No icons: each model shows its provider's mark, read from its id.
const models: ModelOption[] = [
  { id: "claude-opus-5.5", name: "Claude Opus 5.5" },
  { id: "claude-sonnet-5.5", name: "Claude Sonnet 5.5" },
  { id: "gpt-6.2-sol", name: "GPT-6.2 Sol", contextWindows: ["200k"] },
  { id: "gpt-6.1-terra", name: "GPT-6.1 Terra", efforts: ["low", "medium"], contextWindows: ["200k"] },
  { id: "grok-4.7", name: "Grok 4.7", efforts: [] },
  { id: "claude-haiku-5.5", name: "Claude Haiku 5.5", more: true },
  { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", more: true, contextWindows: ["200k"] },
];

const levels: EffortLevel[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "xhigh", label: "Extra High" },
  { value: "max", label: "Max" },
];

const contextWindows: ContextWindowOption[] = [
  { value: "200k", label: "200K" },
  { value: "1m", label: "1M" },
];

const settings: SettingsMenuSetting[] = [{ type: "toggle", id: "fast", label: "Fast mode" }];

export default function ModelControlExample() {
  const [model, setModel] = createSignal<string | null>("claude-opus-5.5");
  const [effort, setEffort] = createSignal("medium");
  const [contextWindow, setContextWindow] = createSignal("1m");
  const [values, setValues] = createSignal<SettingsValues>({ fast: false });

  return (
    <ModelControl
      models={models}
      model={model()}
      onModelChange={setModel}
      levels={levels}
      effort={effort()}
      onEffortChange={setEffort}
      contextWindows={contextWindows}
      contextWindow={contextWindow()}
      onContextWindowChange={setContextWindow}
      settings={settings}
      values={values()}
      onValuesChange={setValues}
    />
  );
}
