import type { ReviewThread as Thread } from "@kind-ui/agent-ui";
import { useRef, useState } from "react";
import { ReviewThread } from "../../../../src/react/review-thread.js";
import { reviewThread, reviewThreadHost } from "../../shared/review-thread.js";

function Page({ resolved = false }: { resolved?: boolean }) {
  const [thread, setThread] = useState<Thread>({ ...reviewThread, resolved });
  const current = useRef(thread);
  current.current = thread;
  const host = reviewThreadHost(
    () => current.current,
    (next) => {
      current.current = next;
      setThread(next);
    },
  );
  return (
    <div className="w-[30rem] p-6">
      <ReviewThread
        id="thread"
        thread={thread}
        onReply={host.reply}
        onResolve={host.resolve}
        onEditComment={host.edit}
        onDeleteComment={host.remove}
      />
    </div>
  );
}

export const cases = {
  all: () => <Page />,
  resolved: () => <Page resolved />,
};
