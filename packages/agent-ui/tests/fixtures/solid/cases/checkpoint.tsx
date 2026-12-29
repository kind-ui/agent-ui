import type { CheckpointOptions } from "@kind-ui/agent-ui/core";
import type { AgentAction } from "@ui-sdk/solid/agent";
import { createSignal, onSettled } from "solid-js";
import { Checkpoint } from "../../../../src/solid/checkpoint.js";
import { checkpointHost, RESTORE_CHOICES, SCOPED } from "../../shared/checkpoint.js";
import { expose } from "../../shared/expose.js";

const { host, restore, compare } = checkpointHost();

export const allow = (step: AgentAction) => !step.confirm || host.permit;

function Checkpoints(props: { motion?: CheckpointOptions["motion"]; scoped?: boolean }) {
  const [restored, setRestored] = createSignal(false);
  onSettled(() =>
    expose({ kindHost: host, kindCheckpoint: { restore: (next: boolean) => setRestored(next) } }),
  );
  return (
    <div class="flex w-[28rem] flex-col gap-4 p-6">
      <p id="above">Above</p>
      <Checkpoint
        id="checkpoint"
        onRestore={restore}
        restored={restored()}
        motion={props.motion}
        {...(props.scoped ? { ...SCOPED, onCompare: compare } : { description: "Before editing auth.ts" })}
      />
      <p id="below">Below</p>
    </div>
  );
}

export const cases = {
  all: () => <Checkpoints />,
  reduced: () => <Checkpoints motion="reduced" />,
  scoped: () => <Checkpoints scoped />,
  choices: () => <CustomChoices />,
};

function CustomChoices() {
  const [choices, setChoices] = createSignal(RESTORE_CHOICES);
  const [choice, setChoice] = createSignal("");
  const [restoring, setRestoring] = createSignal(false);
  const [restored, setRestored] = createSignal(false);
  return (
    <div class="flex w-[28rem] flex-col gap-4 p-6">
      <Checkpoint
        id="checkpoint"
        restoreChoices={choices()}
        restoring={restoring()}
        restored={restored()}
        onRestore={(id) => {
          setChoice(id);
          setRestoring(true);
        }}
      />
      <p data-choice="">{choice()}</p>
      <button type="button" data-finish="" onClick={() => setRestored(true)}>
        Finish restore
      </button>
      <button
        type="button"
        data-retry=""
        onClick={() => {
          setChoices([
            { id: "latest", label: "Latest revision" },
            { id: "original", label: "Original revision" },
          ]);
          queueMicrotask(() => setRestoring(false));
        }}
      >
        Replace choices and retry
      </button>
    </div>
  );
}
