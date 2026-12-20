import type { Connector } from "@kind-ui/agent-ui";
import { useEffect, useState } from "react";
import { Connectors } from "../../../../src/react/connectors.js";
import { applyToolsChange, connectorsHost, initialConnectors } from "../../shared/connectors.js";

const { host, change, signIn } = connectorsHost();

function Page({ refusing }: { refusing?: boolean }) {
  const [connectors, setConnectors] = useState<Connector[]>(initialConnectors);
  useEffect(() => {
    Object.assign(window, { kindHost: host });
  }, []);
  return (
    <div className="p-6">
      <Connectors
        id="connectors"
        connectors={connectors}
        onToolsChange={(next, details) => {
          change(next, details);
          if (refusing) details.cancel();
          else setConnectors((current) => applyToolsChange(current, next));
        }}
        onSignIn={signIn}
      />
    </div>
  );
}

export const cases = {
  all: () => <Page />,
  refusing: () => <Page refusing />,
};
