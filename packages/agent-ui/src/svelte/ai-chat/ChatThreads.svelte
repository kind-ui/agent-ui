<!--
  A Thread List over `useChatThreads`: each row's run, New chat, and Rename and Delete when your store has them. Other
  props go to the Thread List: name it with `label`.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { ThreadList } from "../thread-list/index.js";
  import type { ChatThreadsResult } from "./threads.svelte.js";

  type Wired = "threads" | "value" | "status" | "onSelect" | "onNew" | "onRename" | "onDelete" | "onLoadMore";
  type ListProps = ComponentProps<typeof ThreadList>;

  let {
    threads,
    ...props
  }: { [Key in keyof ListProps as Key extends Wired ? never : Key]: ListProps[Key] } & {
    /** `useChatThreads()`'s return. */
    threads: ChatThreadsResult<unknown>;
  } = $props();

  const rename = $derived(threads.rename);
  const remove = $derived(threads.remove);
</script>

<ThreadList
  threads={threads.threads}
  value={threads.value}
  status={threads.status}
  onSelect={(id: string) => void threads.open(id)}
  onNew={() => threads.create()}
  onRename={rename && ((id: string, { title }: { title: string }) => rename(id, title))}
  onDelete={remove && ((id: string) => remove(id))}
  onLoadMore={({ reason }: { reason: string }) => {
    if (reason === "retry-press") void threads.refresh();
  }}
  {...props}
/>
