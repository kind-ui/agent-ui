import type { Thread } from "@kind-ui/agent-ui";
import type { AgentAction } from "@ui-sdk/solid/agent";
import { createSignal, onSettled } from "solid-js";
import { ThreadList } from "../../../../src/solid/thread-list.js";
import { createToaster, Toaster } from "../../../../src/solid/toaster.js";
import { expose } from "../../shared/expose.js";
import {
  archivedThreads,
  customRowActions,
  doneThreads,
  threads as fixed,
  INBOX_NOW,
  inboxThreads,
  manyThreads,
  NOW,
  pinnedThreads,
  reordered,
  threadListHost,
} from "../../shared/thread-list.js";

const { host, select, newThread, rename, pin, share, rowAction, remove, loadMore, archive, move } =
  threadListHost();
const queue = createToaster();

export const allow = (step: AgentAction) => !step.confirm || host.permit;

function Threads(props: {
  initial: Thread[];
  confirmDelete?: boolean;
  inbox?: boolean;
  view?: "archived";
  custom?: boolean;
}) {
  const [threads, setThreads] = createSignal(props.initial);
  const [value, setValue] = createSignal<string | null>(props.inbox ? null : (props.initial[1]?.id ?? null));
  const [loadStatus, setLoadStatus] = createSignal<"idle" | "loading" | "error">();
  onSettled(() =>
    expose({
      kindHost: host,
      kindThreadList: { setThreads, setValue, setStatus: setLoadStatus, manyThreads },
    }),
  );
  return (
    <div class="flex h-[600px] w-[400px] flex-col p-2">
      <ThreadList
        id="threads"
        threads={threads()}
        value={value()}
        now={props.inbox ? INBOX_NOW : NOW}
        timeZone="UTC"
        groupBy={props.inbox ? "status" : undefined}
        view={props.view}
        onArchive={props.inbox ? archive : undefined}
        onUnarchive={props.inbox ? archive : undefined}
        onSelect={select}
        onNew={newThread}
        onRename={rename}
        onPinChange={pin}
        onShare={share}
        rowActions={props.custom ? customRowActions : undefined}
        onRowAction={props.custom ? rowAction : undefined}
        onDelete={remove}
        confirmDelete={props.confirmDelete}
        hasMore={props.initial.length > 100}
        onLoadMore={loadMore}
        status={loadStatus()}
      />
    </div>
  );
}

function Shell(props: { toasts?: boolean }) {
  const [threads, setThreads] = createSignal(pinnedThreads);
  const [value, setValue] = createSignal<string | null>("t3");
  onSettled(() => expose({ kindHost: host, kindThreadList: { setThreads } }));
  const change = (id: string, values: Partial<Thread>) =>
    void setThreads((current) => current.map((each) => (each.id === id ? { ...each, ...values } : each)));
  return (
    <div class="flex h-[600px] w-[340px] flex-col p-2">
      <ThreadList
        id="threads"
        threads={threads()}
        value={value()}
        now={NOW}
        timeZone="UTC"
        hoverPreview
        onRename={rename}
        toaster={props.toasts ? queue : undefined}
        onSelect={(id, details) => {
          select(id, details);
          setValue(id);
          details.cancel();
        }}
        onPinChange={(id, { pinned }) => change(id, { pinned })}
        onReorder={(id, details) => {
          move(id, details);
          setThreads((current) => reordered(current, details.order));
        }}
        onArchive={(id, details) => archive(id, details).then(() => change(id, { archived: true }))}
        onUnarchive={(id) => change(id, { archived: false })}
      />
      {props.toasts && <Toaster toaster={queue} />}
    </div>
  );
}

export const cases = {
  pinned: () => <Shell toasts />,
  background: () => <Shell />,
  all: () => <Threads initial={fixed} />,
  custom: () => <Threads initial={fixed} custom />,
  "no-confirm": () => <Threads initial={fixed} confirmDelete={false} />,
  ten: () => <Threads initial={manyThreads(10)} />,
  thousand: () => <Threads initial={manyThreads(1000)} />,
  inbox: () => <Threads initial={inboxThreads} inbox />,
  "nothing-waiting": () => <Threads initial={doneThreads} inbox />,
  archived: () => <Threads initial={archivedThreads} inbox view="archived" />,
};
