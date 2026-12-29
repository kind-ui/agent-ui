<script module lang="ts">
  export const variants = ["all", "refusing", "cost", "controlled"];
</script>

<script lang="ts">
  import type { SettingsValues } from "@kind-ui/agent-ui";
  import type { SettingsMenuChangeDetails } from "@kind-ui/agent-ui/core";
  import type { ChangeDetails } from "@ui-sdk/core";
  import { ModelControl } from "../../../../src/svelte/model-control/index.js";
  import { expose } from "../../shared/expose.js";
  import {
    contextWindows,
    controlHost,
    levels,
    managedSettings,
    modelActions,
    moreModels,
    settings,
  } from "../../shared/model-control.js";
  import { costModels } from "../../shared/model-selector.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();
  let open = $state(false);
  let openRow = $state<string | null>(null);

  const { host, record } = controlHost();
  expose({ kindHost: host });
</script>

{#if variant === "cost"}
  <div class="p-6">
    <ModelControl id="control" models={costModels} defaultModel="claude-sonnet-5.5" {...managedSettings} />
  </div>
{:else}
  <div class="p-6">
    {#if variant === "controlled"}<button type="button" onclick={() => { open = true; openRow = "effort"; }}>Open effort</button>{/if}
    <ModelControl
      id="control"
      open={variant === "controlled" ? open : undefined}
      openRow={variant === "controlled" ? openRow : undefined}
      onOpenChange={(next) => { open = next; if (!next) openRow = null; }}
      onOpenRowChange={(next) => { openRow = next; }}
      shortcut={variant === "controlled" ? "mod+k" : undefined}
      rowShortcuts={variant === "controlled" ? { effort: "mod+e" } : undefined}
      triggerProps={variant === "controlled" ? { id: "model-button", "data-host-trigger": "model" } : undefined}
      models={moreModels}
      {levels}
      {contextWindows}
      {settings}
      defaultModel="opus"
      defaultEffort="medium"
      defaultContextWindow="1m"
      defaultValues={{ fast: false }}
      onModelChange={(value: string, details: ChangeDetails<string>) => {
        record("model")(value, details);
        if (variant === "refusing") details.cancel();
      }}
      onEffortChange={(value: string, details: ChangeDetails<string>) => {
        record("effort")(value, details);
        if (variant === "refusing") details.cancel();
      }}
      onContextWindowChange={record("context-window")}
      onValuesChange={(values: SettingsValues, details: SettingsMenuChangeDetails) =>
        record(details.id)(values[details.id], details)}
      actions={modelActions}
      onAction={record("action")}
    />
  </div>
{/if}
