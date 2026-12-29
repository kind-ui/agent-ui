import { type CheckpointOptions, createFollowController } from "@kind-ui/agent-ui/core";
import type { AgentAction } from "@ui-sdk/react/agent";
import { useEffect, useRef, useState } from "react";
import { Checkpoint } from "../../../../src/react/checkpoint.js";
import { checkpointHost, RESTORE_CHOICES, SCOPED } from "../../shared/checkpoint.js";

const { host, restore, compare } = checkpointHost();

export const allow = (step: AgentAction) => !step.confirm || host.permit;

function Checkpoints({
  motion,
  scoped,
  outside,
}: {
  motion?: CheckpointOptions["motion"];
  scoped?: boolean;
  outside?: boolean;
}) {
  const [restored, setRestored] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const [follow] = useState(() => createFollowController({ initial: false }));
  useEffect(() => {
    Object.assign(window, { kindHost: host, kindCheckpoint: { restore: setRestored }, kindFollow: follow });
    if (viewport.current) return follow.connect(viewport.current);
  }, [follow]);
  return (
    <div className="flex w-[28rem] flex-col gap-4 p-6">
      <p id="above">Above</p>
      {outside && (
        <div ref={viewport} data-host-scroller className="h-24 overflow-auto">
          {Array.from({ length: 12 }, (_, index) => (
            <p key={index}>Message {index + 1}</p>
          ))}
        </div>
      )}
      <Checkpoint
        id="checkpoint"
        description="Before editing auth.ts"
        onRestore={restore}
        restored={restored}
        motion={motion}
        followController={outside ? follow : undefined}
        {...(scoped && { ...SCOPED, onCompare: compare })}
      />
      <p id="below">Below</p>
    </div>
  );
}

function CustomChoices() {
  const [choice, setChoice] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [restored, setRestored] = useState(false);
  return (
    <div className="flex w-[28rem] flex-col gap-4 p-6">
      <Checkpoint
        id="checkpoint"
        restoreChoices={RESTORE_CHOICES}
        restoring={restoring}
        restored={restored}
        onRestore={(choiceId) => {
          setChoice(choiceId);
          setRestoring(true);
        }}
      />
      <p data-choice>{choice}</p>
      <button type="button" onClick={() => setRestored(true)} data-finish>
        Finish restore
      </button>
    </div>
  );
}

export const cases = {
  all: () => <Checkpoints />,
  reduced: () => <Checkpoints motion="reduced" />,
  scoped: () => <Checkpoints scoped />,
  "outside-conversation": () => <Checkpoints scoped outside />,
  choices: () => <CustomChoices />,
};
