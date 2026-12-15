<!--
  A Thread List over `useChatThreads`: each row's run, New chat, and Rename and Delete when your store has them. Other
  props go to the Thread List: name it with `label`.
-->
<script lang="ts">
  import { ThreadList } from "../thread-list/index.js";
  import type { ChatThreadsProps } from "./threads.svelte.js";

  let { threads, ...props }: ChatThreadsProps = $props();

  const rename = $derived(threads.rename);
  const remove = $derived(threads.remove);
</script>

<ThreadList
  {...props}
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
/>
