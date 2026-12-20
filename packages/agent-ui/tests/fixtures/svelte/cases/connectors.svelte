<script module lang="ts">
  export const variants = ["all", "refusing"];
</script>

<script lang="ts">
  import type { Connector } from "@kind-ui/agent-ui";
  import type { ConnectorsToolsChange } from "@kind-ui/agent-ui/core";
  import type { ChangeDetails } from "@ui-sdk/core";
  import { Connectors } from "../../../../src/svelte/connectors/index.js";
  import { applyToolsChange, connectorsHost, initialConnectors } from "../../shared/connectors.js";
  import { expose } from "../../shared/expose.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  const { host, change, signIn } = connectorsHost();
  expose({ kindHost: host });
  let connectors: Connector[] = $state.raw(initialConnectors);
</script>

<div class="p-6">
  <Connectors
    id="connectors"
    {connectors}
    onToolsChange={(next: ConnectorsToolsChange, details: ChangeDetails<string>) => {
      change(next, details);
      if (variant === "refusing") details.cancel();
      else connectors = applyToolsChange(connectors, next);
    }}
    onSignIn={signIn}
  />
</div>
