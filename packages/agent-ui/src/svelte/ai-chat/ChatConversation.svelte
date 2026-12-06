<!--
  The chat's messages in a Conversation, each a Message whose parts render through `ChatMessageParts`. Other props go
  to the Conversation: name it with `aria-label`.
-->
<script lang="ts" generics="UI extends UIMessage">
  
  import { branchesOf } from "@kind-ui/agent-ui/adapters/ai-sdk/branches";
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
  import { useChatView } from "./chat-view.svelte.js";
  import type { ChatConversationProps, UIMessage } from "./view.js";

  let {
    chat,
    tools,
    dynamic,
    data,
    toolTitles,
    approvals,
    group,
    branches,
    emptyTitle,
    emptyDescription,
    ...props
  }: ChatConversationProps<UI> = $props();

  // Earlier messages keep their objects, so a streamed chunk updates only the last row.
  const view = useChatView(
    () => chat,
    () => ({ tools, dynamic, toolTitles, approvals, branches: branchesOf(chat, branches) }),
  );
  const versions = $derived(branches !== undefined && branches !== false);
</script>

<Conversation messageCount={view.messages.length} {...props}>
  <ConversationViewport>
    <ConversationContent>
      {#each view.messages as message, index (message.id)}
        <ChatRow {message} {index} actions={view.actions} {tools} {dynamic} {data} {group} {versions} />
      {/each}{#if emptyTitle !== undefined || emptyDescription !== undefined}
        <ConversationEmpty
          >{#if emptyTitle !== undefined}<ConversationEmptyTitle>{emptyTitle}</ConversationEmptyTitle
            >{/if}{#if emptyDescription !== undefined}<ConversationEmptyDescription
              >{emptyDescription}</ConversationEmptyDescription
            >{/if}</ConversationEmpty
        >
      {/if}<ConversationSkeleton /><ConversationLoading /><ConversationError />
    </ConversationContent>
  </ConversationViewport
  ><ConversationJump />
</Conversation>
