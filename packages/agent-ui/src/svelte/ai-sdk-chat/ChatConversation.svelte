<!--
  The chat's messages in a Conversation, each a Message whose parts render through `ChatMessageParts`. Other props go
  to the Conversation: name it with `aria-label`.
-->
<script module lang="ts">
  import type { ChatChanges } from "@kind-ui/agent-ui/adapters/ai-sdk";

  const NO_CHANGES: ChatChanges = {};
</script>

<script lang="ts" generics="UI extends UIMessage">
  import type { ChatViewMessage } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { branchesOf } from "@kind-ui/agent-ui/adapters/ai-sdk/branches";
  import {
    chatMarkdown,
    chatViewFor,
    editNote,
    EMPTY_TITLE,
    followUpsOf,
  } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
  import { createSpeechSynthesis, downloadText } from "@kind-ui/agent-ui/core";
  import type { Snippet } from "svelte";
  import { ConnectionStatus } from "../connection-status/index.js";
  import {
    Conversation,
    ConversationContent,
    ConversationEmpty,
    ConversationEmptyDescription,
    ConversationEmptyTitle,
    ConversationError,
    ConversationJump,
    ConversationLoading,
    ConversationSkeleton,
    ConversationViewport,
  } from "../conversation/index.js";
  import ChatRow from "./ChatRow.svelte";
  import ChatStartersRow from "./ChatStartersRow.svelte";
  import { useChatView } from "./chat-view.svelte.js";
  import type { ChatConversationProps, UIMessage } from "./view.js";

  let {
    chat,
    tools,
    dynamic,
    data,
    approvals,
    group,
    branches,
    connection,
    changes = true,
    copy = true,
    actionsVisibility,
    readAloud,
    onFeedback,
    messageActions,
    messageFooter,
    header,
    emptyTitle = EMPTY_TITLE,
    emptyDescription,
    starters,
    followUps,
    ...props
  }: ChatConversationProps<UI> = $props();

  // Earlier messages keep their objects, so a streamed chunk updates only the last row.
  const versions = $derived(branchesOf(chat, branches ?? true));
  const view = useChatView(
    () => chat,
    () => ({ tools, dynamic, approvals, branches: versions, connection }),
  );
  // Retry only once the transport has given up: while it reconnects, another try would race it.
  const retry = $derived(
    view.connection?.state === "offline" ? () => connection?.reconnect(chat) : undefined,
  );
  const rowChanges = $derived(
    changes === false ? undefined : changes === true ? NO_CHANGES : (changes as ChatChanges),
  );
  // Reads the newest messages when called, so rows don't render again for it.
  const downloadChat = () => downloadText(chatMarkdown(view.messages), "chat.md", "text/markdown");
  const speech = $derived(readAloud === true ? createSpeechSynthesis() : readAloud || undefined);
  const showTitle = $derived(emptyTitle !== false && emptyTitle !== "");
  const last = $derived(view.messages.at(-1));
  const offered = $derived(
    followUps &&
      !view.running &&
      // As the composer's Send: nothing is offered while the turn waits on the person, like for an approval.
      !chatViewFor(chat).waiting(chat) &&
      last?.role === "assistant" &&
      last.status === "complete"
      ? followUpsOf(last, followUps)
      : undefined,
  );
</script>

<Conversation messageCount={view.messages.length} data-kind-chat="" {...props}
  >{#if header}<div data-chat-header="">{@render header()}</div>{/if}<ConversationViewport>
    <ConversationContent>
      {#each view.messages as message, index (message.branch?.key ?? message.id)}
        <ChatRow
          {message}
          {index}
          followUps={message === last && offered?.length ? offered : undefined}
          editNote={message.role === "user" && message.revisable
            ? () => editNote(view.messages, message.id, versions !== undefined)
            : undefined}
          actions={view.actions}
          {tools}
          {dynamic}
          {data}
          {group}
          changes={rowChanges}
          {copy}
          {actionsVisibility}
          speech={message.role === "user" ? undefined : speech}
          {downloadChat}
          {onFeedback}
          messageActions={messageActions as Snippet<[ChatViewMessage]> | undefined}
          messageFooter={messageFooter as Snippet<[ChatViewMessage]> | undefined}
        />
      {/each}{#if showTitle || emptyDescription !== undefined || starters?.length}
        <ConversationEmpty
          >{#if showTitle}<ConversationEmptyTitle>{emptyTitle}</ConversationEmptyTitle
            >{/if}{#if emptyDescription !== undefined}<ConversationEmptyDescription
              >{emptyDescription}</ConversationEmptyDescription
            >{/if}{#if starters?.length}<ChatStartersRow
                {starters}
                actions={view.actions}
              />{/if}</ConversationEmpty
        >
      {/if}<ConversationSkeleton /><ConversationLoading /><ConversationError />
    </ConversationContent>
  </ConversationViewport
  ><ConversationJump />{#if view.connection}<ConnectionStatus
      state={view.connection.state}
      resuming={view.connection.resuming}
      onRetry={retry}
    />{/if}
</Conversation>
