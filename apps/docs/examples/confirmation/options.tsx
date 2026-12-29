"use client";

import type { Approval } from "@kind-ui/agent-ui";
import { useState } from "react";
import {
  Confirmation,
  ConfirmationBody,
  ConfirmationChoices,
  ConfirmationMore,
  ConfirmationOption,
  ConfirmationOutcome,
  ConfirmationTitle,
} from "@/components/ui/confirmation";

const decisionOptions = [
  { id: "skip", label: "Not now" },
  { id: "once", label: "Allow once" },
  { id: "session", label: "Allow for this session" },
  { id: "project", label: "Allow for this project" },
  { id: "always", label: "Always allow" },
  { id: "never", label: "Never allow" },
];

export default function ConfirmationOptionsExample() {
  const [approval, setApproval] = useState<Approval>({
    approvalId: "sync",
    generation: 1,
    state: "requested",
  });
  return (
    <div className="max-w-80">
      <Confirmation
        label="Sync account preferences?"
        approval={approval}
        decisionOptions={decisionOptions}
        maxVisibleOptions={3}
        onDecision={({ optionId }) =>
          setApproval({
            ...approval,
            state: "responded",
            decision: { approved: optionId !== "skip", optionId },
          })
        }
      >
        <ConfirmationTitle />
        <ConfirmationBody>Choose how long the sync permission should apply.</ConfirmationBody>
        <ConfirmationChoices>
          {({ decisionOptions: choices }) => (
            <>
              {choices.map(({ id }) => (
                <ConfirmationOption key={id} value={id} />
              ))}
              <ConfirmationMore />
            </>
          )}
        </ConfirmationChoices>
        <ConfirmationOutcome />
      </Confirmation>
    </div>
  );
}
