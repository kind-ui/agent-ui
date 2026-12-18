import type { Connector } from "@kind-ui/agent-ui";
import { createSignal, onSettled } from "solid-js";
import { Connectors } from "../../../../src/solid/connectors.js";
import { applyToolsChange, connectorsHost, initialConnectors } from "../../shared/connectors.js";
import { expose } from "../../shared/expose.js";

const { host, change, signIn } = connectorsHost();

function Page(props: { refusing?: boolean }) {
  const [connectors, setConnectors] = createSignal<Connector[]>(initialConnectors);
  onSettled(() => expose({ kindHost: host }));
  return (
    <div class="p-6">
      <Connectors
        id="connectors"
        connectors={connectors()}
        onToolsChange={(next, details) => {
          change(next, details);
          if (props.refusing) details.cancel();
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
