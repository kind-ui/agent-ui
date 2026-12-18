import type { DiffFile } from "@kind-ui/agent-ui";
import { createSignal, onSettled } from "solid-js";
import { ChangeReview } from "../../../../src/solid/change-review.js";
import { type ChangeReviewLog, manyFiles, review } from "../../shared/change-review.js";
import { createDiffHost } from "../../shared/diff.js";
import { expose } from "../../shared/expose.js";

const log: ChangeReviewLog = { selected: [] };

function Live(props: { initial: DiffFile[]; actions?: boolean; refuse?: boolean }) {
  const [list, setList] = createSignal(props.initial);
  let current = props.initial;
  const host = createDiffHost(
    () => current,
    (next) => {
      current = next;
      setList(next);
    },
  );
  const actions = props.actions !== false;
  onSettled(() => expose({ kindDiff: host.handle, kindLog: log }));
  return (
    <div class="flex w-[64rem] max-w-full flex-col gap-4 p-6">
      <button type="button">Before</button>
      <ChangeReview
        id="review"
        files={list()}
        onSelectedChange={(path, details) => {
          log.selected.push(`${path} ${details.reason}`);
          if (props.refuse) details.cancel();
        }}
        onKeep={actions ? host.onKeep : undefined}
        onUndo={actions ? host.onUndo : undefined}
      />
      <button type="button">After</button>
    </div>
  );
}

export const cases = {
  all: () => <Live initial={review} />,
  static: () => <Live initial={review} actions={false} />,
  refused: () => <Live initial={review} refuse />,
  budget: (params: URLSearchParams) => <Live initial={manyFiles(Number(params.get("files") ?? 5))} />,
};

// The Diff asks a person to confirm an agent's actions while Undo is offered; the spec plays that person.
export const allow = () => true;
