<script lang="ts">
  import type { ContextWindowOption, EffortLevel, ModelOption, SettingsValues } from "@kind-ui/agent-ui";
  import { ModelControl } from "@/components/ui/svelte/model-control/index.js";
  import type { SettingsMenuSetting } from "@/components/ui/svelte/settings-menu/index.js";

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

  let model: string | null = $state("claude-opus-5.5");
  let effort = $state("medium");
  let contextWindow = $state("1m");
  let values: SettingsValues = $state.raw({ fast: false });
</script>

<ModelControl
  {models}
  bind:model
  {levels}
  bind:effort
  {contextWindows}
  bind:contextWindow
  {settings}
  bind:values
/>
