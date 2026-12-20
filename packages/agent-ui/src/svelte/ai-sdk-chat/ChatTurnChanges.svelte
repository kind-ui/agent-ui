<!-- The files a finished turn changed, folded under it: "3 files changed +12 −3" with Review. -->
<script lang="ts">
  import {
    type ChatChanges,
    type ChatChangeTarget,
    type ChatViewMessage,
    turnChanges,
  } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { type ChatChangeDecisions, decide, withDecisions } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
  import type { DiffTarget } from "@kind-ui/agent-ui/core";
  import { ChangeReview } from "../change-review/index.js";
  import type { ChatMessagePartsProps } from "./view.js";

  let {
    message,
    tools,
    dynamic,
    changes,
  }: {
    message: ChatViewMessage;
    changes: ChatChanges;
  } & Pick<ChatMessagePartsProps, "tools" | "dynamic"> = $props();

  let decided = $state.raw<ChatChangeDecisions>({});
  const turn = $derived(changes.files?.(message) ?? turnChanges(message, { tools, dynamic }));
  const files = $derived(withDecisions(turn, decided));
  // The row keeps a decision once your call resolves, so Diff shows Kept or Undone without new files from you.
  const run = (handler: ChatChanges["onKeep"], decision: "kept" | "undone") =>
    handler &&
    (async (target: DiffTarget) => {
      await handler(target as ChatChangeTarget, message);
      decided = decide(decided, turn, target, decision);
    });
  const onKeep = $derived(run(changes.onKeep, "kept"));
  const onUndo = $derived(run(changes.onUndo, "undone"));
  const review = (expanded: boolean) => {
    if (expanded) changes.onReview?.(files, message);
  };
</script>

{#if files.length > 0}{#if changes.onReview}<ChangeReview
      data-chat-changes=""
      collapsible
      {files}
      {onKeep}
      {onUndo}
      bind:expanded={() => false, review}
    />{:else}<ChangeReview data-chat-changes="" collapsible {files} {onKeep} {onUndo} />{/if}{/if}
