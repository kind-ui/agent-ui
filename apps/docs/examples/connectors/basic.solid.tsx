import type { Connector } from "@kind-ui/agent-ui";
import { createSignal } from "solid-js";
import { Connectors } from "@/components/ui/solid/connectors";

const initial: Connector[] = [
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
];

export default function ConnectorsExample() {
  const [connectors, setConnectors] = createSignal(initial);
  return (
    <Connectors
      connectors={connectors()}
      onToolsChange={({ connector, tools, enabled }) =>
        setConnectors((current) =>
          current.map((each) =>
            each.id !== connector
              ? each
              : {
                  ...each,
                  tools: each.tools?.map((tool) => (tools.includes(tool.id) ? { ...tool, enabled } : tool)),
                },
          ),
        )
      }
      onSignIn={(connector) =>
        setConnectors((current) =>
          current.map((each) =>
            each.id === connector
              ? {
                  ...each,
                  status: "connected",
                  tools: [{ id: "search_files", name: "Search files", enabled: true }],
                }
              : each,
          ),
        )
      }
    />
  );
}
