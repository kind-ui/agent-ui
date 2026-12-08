<script module lang="ts">
  export const variants = ["all", "reduced", "refusing", "long"];
</script>

<script lang="ts">
  import type { SettingsValues } from "@kind-ui/agent-ui";
  import type { SettingsMenuChangeDetails } from "@kind-ui/agent-ui/core";
  import { SettingsMenu } from "../../../../src/svelte/settings-menu/index.js";
  import { expose } from "../../shared/expose.js";
  import { initialValues, longSettings, longValues, settings, settingsMenuHost } from "../../shared/settings-menu.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  const { host, change } = settingsMenuHost();
  expose({ kindHost: host });
  // svelte-ignore state_referenced_locally
  let values: SettingsValues = $state.raw(variant === "long" ? longValues : initialValues);
</script>

<div class="p-6">
  <SettingsMenu
    id="settings"
    settings={variant === "long" ? longSettings : settings}
    {values}
    onValuesChange={(next: SettingsValues, details: SettingsMenuChangeDetails) => {
      change(next, details);
      if (variant === "refusing") details.cancel();
      else values = next;
    }}
    motion={variant === "reduced" ? "reduced" : undefined}
  />
</div>
