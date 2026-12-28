<script module lang="ts">
  export const variants = ["all", "refusing", "cost"];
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

  const { host, record } = controlHost();
  expose({ kindHost: host });
</script>

{#if variant === "cost"}
  <div class="p-6">
    <ModelControl id="control" models={costModels} defaultModel="claude-sonnet-5.5" {...managedSettings} />
  </div>
{:else}
  <div class="p-6">
    <ModelControl
      id="control"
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
