import type { Approval } from "@kind-ui/agent-ui";
import type { ConfirmationOptionDecision } from "@kind-ui/agent-ui/core";
import { createSignal, For } from "solid-js";
import {
  Confirmation,
  ConfirmationBody,
  ConfirmationChoices,
  ConfirmationMore,
  ConfirmationOption,
  ConfirmationOutcome,
  ConfirmationTitle,
} from "@/components/ui/solid/confirmation";

const decisionOptions = [
  { id: "skip", label: "Not now" },
  { id: "once", label: "Allow once" },
  { id: "session", label: "Allow for this session" },
  { id: "project", label: "Allow for this project" },
  { id: "always", label: "Always allow" },
  { id: "never", label: "Never allow" },
];

export default function ConfirmationOptionsExample() {
  const [approval, setApproval] = createSignal<Approval>({
    approvalId: "sync",
    generation: 1,
    state: "requested",
  });
  const onDecision = ({ optionId }: ConfirmationOptionDecision) =>
    setApproval({
      ...approval(),
      state: "responded",
      decision: { approved: optionId !== "skip", optionId },
    });
  return (
    <div class="max-w-80">
      <Confirmation
        label="Sync account preferences?"
        approval={approval()}
        decisionOptions={decisionOptions}
        maxVisibleOptions={3}
        onDecision={onDecision}
      >
        <ConfirmationTitle />
        <ConfirmationBody>Choose how long the sync permission should apply.</ConfirmationBody>
        <ConfirmationChoices>
          {(state) => (
            <>
              <For each={state.decisionOptions} keyed={(option) => option.id}>
                {(option) => <ConfirmationOption value={option().id} />}
              </For>
              <ConfirmationMore />
            </>
          )}
        </ConfirmationChoices>
        <ConfirmationOutcome />
      </Confirmation>
    </div>
  );
}
