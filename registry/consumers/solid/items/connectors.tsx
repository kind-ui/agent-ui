import { Connectors } from "../components/ui/solid/connectors.js";

export default function ConnectorsItem() {
  return (
    <Connectors
      connectors={[
        {
          id: "github",
          name: "GitHub",
          status: "connected",
          tools: [{ id: "search_issues", name: "Search issues", enabled: true }],
        },
      ]}
    />
  );
}
