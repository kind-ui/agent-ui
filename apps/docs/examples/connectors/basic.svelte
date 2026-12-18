<script lang="ts">
  import type { Connector } from "@kind-ui/agent-ui";
  import { Connectors } from "@/components/ui/svelte/connectors/index.js";

  let connectors: Connector[] = $state.raw([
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
</script>

<Connectors
  {connectors}
  onToolsChange={({ connector, tools, enabled }) =>
    (connectors = connectors.map((each) =>
      each.id !== connector
        ? each
        : { ...each, tools: each.tools?.map((tool) => (tools.includes(tool.id) ? { ...tool, enabled } : tool)) },
    ))}
  onSignIn={(connector) =>
    (connectors = connectors.map((each) =>
      each.id === connector
        ? { ...each, status: "connected", tools: [{ id: "search_files", name: "Search files", enabled: true }] }
        : each,
    ))}
/>
