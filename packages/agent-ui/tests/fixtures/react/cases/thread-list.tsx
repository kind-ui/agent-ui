import type { Thread } from "@kind-ui/agent-ui";
import type { AgentAction } from "@ui-sdk/react/agent";
import { useEffect, useRef, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { ThreadList } from "../../../../src/react/thread-list.js";
import { createToaster, Toaster } from "../../../../src/react/toaster.js";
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

function Threads({
  initial,
  confirmDelete,
  inbox,
  view,
  custom,
}: {
  initial: Thread[];
  confirmDelete?: boolean;
  inbox?: boolean;
  view?: "archived";
  custom?: boolean;
}) {
  const [threads, setThreads] = useState(initial);
  const [value, setValue] = useState<string | null>(inbox ? null : (initial[1]?.id ?? null));
  const [loadStatus, setLoadStatus] = useState<"idle" | "loading" | "error">();
  useEffect(() => {
    Object.assign(window, {
      kindHost: host,
      kindThreadList: { setThreads, setValue, setStatus: setLoadStatus, manyThreads },
    });
  }, []);
  return (
    <div className="flex h-[600px] w-[400px] flex-col p-2">
      <ThreadList
        id="threads"
        threads={threads}
        value={value}
        now={inbox ? INBOX_NOW : NOW}
        timeZone="UTC"
        groupBy={inbox ? "status" : undefined}
        view={view}
        onArchive={inbox ? archive : undefined}
        onUnarchive={inbox ? archive : undefined}
        onSelect={select}
        onNew={newThread}
        onRename={rename}
        onPinChange={pin}
        onShare={share}
        rowActions={custom ? customRowActions : undefined}
        onRowAction={custom ? rowAction : undefined}
        onDelete={remove}
        confirmDelete={confirmDelete}
        hasMore={initial.length > 100}
        onLoadMore={loadMore}
        status={loadStatus}
      />
    </div>
  );
}

function Shell({ toasts }: { toasts?: boolean }) {
  const [threads, setThreads] = useState(pinnedThreads);
  const [value, setValue] = useState("t3");
  useEffect(() => {
    Object.assign(window, { kindHost: host, kindThreadList: { setThreads } });
  }, []);
  const setArchived = (id: string, archived: boolean) =>
    setThreads((current) => current.map((each) => (each.id === id ? { ...each, archived } : each)));
  return (
    <div className="flex h-[600px] w-[340px] flex-col p-2">
      <ThreadList
        id="threads"
        threads={threads}
        value={value}
        now={NOW}
        timeZone="UTC"
        hoverPreview
        onRename={rename}
        toaster={toasts ? queue : undefined}
        onSelect={(id, details) => {
          select(id, details);
          setValue(id);
          details.cancel();
        }}
        onPinChange={(id, { pinned }) =>
          setThreads((current) => current.map((each) => (each.id === id ? { ...each, pinned } : each)))
        }
        onReorder={(id, details) => {
          move(id, details);
          setThreads((current) => reordered(current, details.order));
        }}
        onArchive={(id, details) => archive(id, details).then(() => setArchived(id, true))}
        onUnarchive={(id) => setArchived(id, false)}
      />
      {toasts && <Toaster toaster={queue} />}
    </div>
  );
}

// Server-renders the pinned list, focuses a link, then hydrates it in place.
function Hydrated() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = document.createElement("div");
    host.current?.append(container);
    const errors: string[] = [];
    container.innerHTML = renderToString(<Shell />);
    const link = container.querySelector<HTMLElement>('a[href="#p2"]');
    link?.focus();
    const Check = () => {
      useEffect(() => {
        requestAnimationFrame(() => {
          const kept = !!link?.isConnected && document.activeElement === link;
          Object.assign(window, { kindHydration: { kept, errors } });
        });
      }, []);
      return <Shell />;
    };
    const root = hydrateRoot(container, <Check />, {
      onRecoverableError: (error) => errors.push(String(error)),
    });
    return () =>
      queueMicrotask(() => {
        root.unmount();
        container.remove();
      });
  }, []);
  return <div ref={host} />;
}

export const cases = {
  pinned: () => <Shell toasts />,
  hydrate: () => <Hydrated />,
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
