<script lang="ts">
export const variants = ["all", "refusing"] as const;
</script>

<script setup lang="ts">
import type { Connector } from "@kind-ui/agent-ui";
import type { ConnectorsChangeReason, ConnectorsToolsChange } from "@kind-ui/agent-ui/core";
import type { ChangeDetails } from "@ui-sdk/core";
import { onMounted, shallowRef } from "vue";
import { Connectors } from "../../../../src/vue/connectors.js";
import { applyToolsChange, connectorsHost, initialConnectors } from "../../shared/connectors.js";
import { expose } from "../../shared/expose.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const { host, change, signIn } = connectorsHost();
const connectors = shallowRef<Connector[]>(initialConnectors);

function onToolsChange(next: ConnectorsToolsChange, details: ChangeDetails<ConnectorsChangeReason>) {
  change(next, details);
  if (props.variant === "refusing") details.cancel();
  else connectors.value = applyToolsChange(connectors.value, next);
}

onMounted(() => expose({ kindHost: host }));
</script>

<template>
  <div class="p-6">
    <Connectors id="connectors" :connectors="connectors" @tools-change="onToolsChange" @sign-in="signIn" />
  </div>
</template>
