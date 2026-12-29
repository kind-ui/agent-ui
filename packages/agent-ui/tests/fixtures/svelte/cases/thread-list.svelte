<script module lang="ts">
  import type { AgentAction } from "@ui-sdk/svelte/agent";
  import { threadListHost } from "../../shared/thread-list.js";

  export const variants = [
    "all",
    "custom",
    "no-confirm",
    "ten",
    "thousand",
    "inbox",
    "nothing-waiting",
    "archived",
    "pinned",
    "background",
  ];

  const { host, select, newThread, rename, pin, share, rowAction, remove, loadMore, archive, move } =
    threadListHost();

  export const allow = (step: AgentAction) => !step.confirm || host.permit;
</script>

<script lang="ts">
  import type { Thread } from "@kind-ui/agent-ui";
  import { untrack } from "svelte";
  import { ThreadList } from "../../../../src/svelte/thread-list/index.js";
  import { createToaster, Toaster } from "../../../../src/svelte/toaster/index.js";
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
  } from "../../shared/thread-list.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  const inbox = untrack(() => ["inbox", "nothing-waiting", "archived"].includes(variant));
  const shell = untrack(() => variant === "pinned" || variant === "background");
  const queue = createToaster();
  const initial = untrack(() =>
    shell
      ? pinnedThreads
      : variant === "ten"
      ? manyThreads(10)
      : variant === "thousand"
        ? manyThreads(1000)
        : variant === "inbox"
          ? inboxThreads
          : variant === "nothing-waiting"
            ? doneThreads
            : variant === "archived"
              ? archivedThreads
              : fixed,
  );
  let threads = $state.raw(initial);
  let value = $state<string | null>(shell ? "t3" : inbox ? null : (initial[1]?.id ?? null));
  let status = $state<"idle" | "loading" | "error">();

  const change = (id: string, values: Partial<Thread>) => {
    threads = threads.map((each) => (each.id === id ? { ...each, ...values } : each));
  };

  expose({
    kindHost: host,
    kindThreadList: {
      setThreads: (next: Thread[] | ((threads: Thread[]) => Thread[])) =>
        (threads = typeof next === "function" ? next(threads) : next),
      setValue: (next: string | null) => (value = next),
      setStatus: (next: "idle" | "loading" | "error") => (status = next),
      manyThreads,
    },
  });
</script>

{#if shell}
  <div class="flex h-[600px] w-[340px] flex-col p-2">
    <ThreadList
      id="threads"
      {threads}
      {value}
      now={NOW}
      timeZone="UTC"
      hoverPreview
      onRename={rename}
      toaster={variant === "pinned" ? queue : undefined}
      onSelect={(id, details) => {
        select(id, details);
        value = id;
        details.cancel();
      }}
      onPinChange={(id, { pinned }) => change(id, { pinned })}
      onReorder={(id, details) => {
        move(id, details);
        threads = reordered(threads, details.order);
      }}
      onArchive={(id, details) => archive(id, details).then(() => change(id, { archived: true }))}
      onUnarchive={(id) => change(id, { archived: false })}
    />
    {#if variant === "pinned"}<Toaster toaster={queue} />{/if}
  </div>
{:else}<div class="flex h-[600px] w-[400px] flex-col p-2">
  <ThreadList
    id="threads"
    {threads}
    {value}
    now={inbox ? INBOX_NOW : NOW}
    timeZone="UTC"
    groupBy={inbox ? "status" : undefined}
    view={variant === "archived" ? "archived" : undefined}
    onArchive={inbox ? archive : undefined}
    onUnarchive={inbox ? archive : undefined}
    onSelect={select}
    onNew={newThread}
    onRename={rename}
    onPinChange={pin}
    onShare={share}
    rowActions={variant === "custom" ? customRowActions : undefined}
    onRowAction={variant === "custom" ? rowAction : undefined}
    onDelete={remove}
    confirmDelete={variant === "no-confirm" ? false : undefined}
    hasMore={initial.length > 100}
    onLoadMore={loadMore}
    {status}
  />
</div>{/if}
