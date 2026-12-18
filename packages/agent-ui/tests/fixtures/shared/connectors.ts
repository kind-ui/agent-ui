import type { Connector } from "@kind-ui/agent-ui";
import type { ConnectorsToolsChange } from "@kind-ui/agent-ui/core";

export const initialConnectors: Connector[] = [
  {
    id: "github",
    name: "GitHub",
    status: "connected",
    tools: [
      { id: "search_issues", name: "Search issues", enabled: true },
      {
        id: "create_pr",
        name: "Create pull request",
        description: "Opens a branch's pull request",
        enabled: true,
      },
      { id: "merge_pr", name: "Merge pull request", enabled: false },
    ],
  },
  {
    id: "linear",
    name: "Linear",
    status: "connected",
    tools: [
      { id: "list_issues", name: "List issues", enabled: true },
      { id: "update_issue", name: "Update issue", enabled: true },
    ],
  },
  { id: "drive", name: "Google Drive", status: "needs-auth" },
  { id: "sentry", name: "Sentry", status: "connecting" },
  { id: "postgres", name: "Postgres", status: "error", error: "Connection refused" },
];

/** Applies a change to the connectors, as a host that owns `enabled` does. */
export const applyToolsChange = <Item extends Connector<unknown>>(
  connectors: Item[],
  change: ConnectorsToolsChange,
): Item[] =>
  connectors.map((connector) =>
    connector.id !== change.connector
      ? connector
      : {
          ...connector,
          tools: connector.tools?.map((tool) =>
            change.tools.includes(tool.id) ? { ...tool, enabled: change.enabled } : tool,
          ),
        },
  );

export function connectorsHost() {
  const changes: (ConnectorsToolsChange & { reason: string; source?: string })[] = [];
  const signIns: { connector: string; source: string }[] = [];
  return {
    host: { changes, signIns },
    change: (change: ConnectorsToolsChange, details: { reason: string; source?: string }) =>
      changes.push({ ...change, reason: details.reason, source: details.source }),
    signIn: (connector: string, details: { source: string }) =>
      signIns.push({ connector, source: details.source }),
  };
}
