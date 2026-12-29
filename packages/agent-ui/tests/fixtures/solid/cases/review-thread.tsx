import { createSignal } from "solid-js";
import { ReviewThread } from "../../../../src/solid/review-thread.js";
import { reviewThread, reviewThreadHost } from "../../shared/review-thread.js";

function Page(props: { resolved?: boolean }) {
  const [thread, setThread] = createSignal({ ...reviewThread, resolved: props.resolved === true });
  const host = reviewThreadHost(thread, (next) => setThread({ ...next, resolved: next.resolved === true }));
  return (
    <div class="w-[30rem] p-6">
      <ReviewThread
        id="thread"
        thread={thread()}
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
