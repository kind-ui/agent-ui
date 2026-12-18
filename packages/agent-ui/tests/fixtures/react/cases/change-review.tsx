import type { DiffFile } from "@kind-ui/agent-ui";
import { useEffect, useState } from "react";
import { ChangeReview } from "../../../../src/react/change-review.js";
import { type ChangeReviewLog, manyFiles, review } from "../../shared/change-review.js";
import { createDiffHost } from "../../shared/diff.js";
import { expose } from "../../shared/expose.js";

const log: ChangeReviewLog = { selected: [] };

function Live({
  initial,
  actions = true,
  refuse,
}: {
  initial: DiffFile[];
  actions?: boolean;
  refuse?: boolean;
}) {
  const [list, setList] = useState(initial);
  // One host per mount, exposed from an effect, so StrictMode's second render doesn't swap it for another.
  const [host] = useState(() => {
    let current = initial;
    return createDiffHost(
      () => current,
      (next) => {
        current = next;
        setList(next);
      },
    );
  });
  useEffect(() => expose({ kindDiff: host.handle, kindLog: log }), [host]);
  return (
    <div className="flex w-[64rem] max-w-full flex-col gap-4 p-6">
      <button type="button">Before</button>
      <ChangeReview
        id="review"
        files={list}
        onSelectedChange={(path, details) => {
          log.selected.push(`${path} ${details.reason}`);
          if (refuse) details.cancel();
        }}
        {...(actions && { onKeep: host.onKeep, onUndo: host.onUndo })}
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
