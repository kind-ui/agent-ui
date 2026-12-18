<script setup lang="ts">
import type { Connector } from "@kind-ui/agent-ui";
import type { ConnectorsToolsChange } from "@kind-ui/agent-ui/core";
import { shallowRef } from "vue";
import { Connectors } from "@/components/ui/vue/connectors";

const connectors = shallowRef<Connector[]>([
  {
    id: "github",
    name: "GitHub",
    status: "connected",
    tools: [
      { id: "search_issues", name: "Search issues", enabled: true },
      { id: "create_pr", name: "Create pull request", enabled: true },
      { id: "merge_pr", name: "Merge pull request", enabled: false },
    ],
  },
  { id: "drive", name: "Google Drive", status: "needs-auth" },
  { id: "postgres", name: "Postgres", status: "error", error: "Connection refused" },
]);

function toggle({ connector, tools, enabled }: ConnectorsToolsChange) {
  connectors.value = connectors.value.map((each) =>
    each.id !== connector
      ? each
      : {
          ...each,
          tools: each.tools?.map((tool) => (tools.includes(tool.id) ? { ...tool, enabled } : tool)),
        },
  );
}

function signIn(connector: string) {
  connectors.value = connectors.value.map((each) =>
    each.id === connector
      ? { ...each, status: "connected", tools: [{ id: "search_files", name: "Search files", enabled: true }] }
      : each,
  );
}
</script>

<template>
  <Connectors :connectors="connectors" @tools-change="toggle" @sign-in="signIn" />
</template>
