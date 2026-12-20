<!--
  The chat's messages in a Conversation, each a Message whose parts render through `ChatMessageParts`. Other props go
  to the Conversation: name it with `aria-label`.
-->
<script module lang="ts">
  import type { ChatChanges } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import type { ConversationPosition } from "@kind-ui/agent-ui/core";

  const NO_CHANGES: ChatChanges = {};
  // Where each chat's reader was, by chat id, for the tab's life.
  const positions = new Map<string, ConversationPosition>();
</script>

<script lang="ts" generics="UI extends UIMessage">
  import type { ChatViewMessage } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { branchesOf } from "@kind-ui/agent-ui/adapters/ai-sdk/branches";
  import {
    createNewSince,
    createSearchMessages,
    EMPTY_TITLE,
      rowEstimate,
    starterItems,
    starterPrompt,
  } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
  import { type ConversationState, createConversationController } from "@kind-ui/agent-ui/core";
  import type { Snippet } from "svelte";
  import { ConnectionStatus } from "../connection-status/index.js";
  import {
    Conversation,
    ConversationContent,
    ConversationEmpty,
    ConversationEmptyDescription,
    ConversationEmptyTitle,
    ConversationEarlier,
    ConversationError,
    ConversationJump,
    ConversationLoading,
    ConversationMarks,
    ConversationSkeleton,
    ConversationViewport,
  } from "../conversation/index.js";
  import { ConversationSearch } from "../conversation-search/index.js";
  import { Suggestion } from "../suggestion/index.js";
  import ChatRow from "./ChatRow.svelte";
  import { useChatView } from "./chat-view.svelte.js";
  import type { ChatConversationProps, UIMessage } from "./view.js";

  let {
    chat,
    extensions,
    tools,
    dynamic,
    data,
    approvals,
    group,
    branches,
    connection,
    changes = true,
    copy = true,
    onFeedback,
    messageActions,
    messageFooter,
    usage = false,
    header,
    emptyTitle = EMPTY_TITLE,
    emptyDescription,
    starters,
    virtualize = true,
    search = true,
    positionKey,
    anchorTurns = true,
    lastSeenAt,
    lastSeenId,
    controller: hostController,
    ...props
  }: ChatConversationProps<UI> = $props();

  // Earlier messages keep their objects, so a streamed chunk updates only the last row.
  const view = useChatView(
    () => chat,
    () => ({
      tools,
      dynamic,
      approvals,
      branches: branchesOf(chat, branches ?? true),
      connection,
    }),
  );
  // Retry only once the transport has given up: while it reconnects, another try would race it.
  const retry = $derived(
    view.connection?.state === "offline" ? () => connection?.reconnect(chat) : undefined,
  );
  const rowChanges = $derived(
    changes === false ? undefined : changes === true ? NO_CHANGES : (changes as ChatChanges),
  );
  const showTitle = $derived(emptyTitle !== false && emptyTitle !== "");
  const ownController = createConversationController();
  const controller = $derived(hostController ?? ownController);
  const searchMessages = createSearchMessages();
  let marks: readonly number[] = $state.raw([]);
  const finder = $derived(search === false ? undefined : search === true ? {} : search);
  const position = $derived(
    positionKey === false ? {} : { positionKey: positionKey ?? chat.id, positions },
  );
  // The virtualizer asks for keys and estimates by index, reading the newest messages. Rows are keyed by their
  // message's versions, so switching keeps the row and its focus; virtualized, by index, so each measurement stays
  // with its row.
  const rowKey = (index: number) => {
    const message = view.messages[index];
    return message ? (message.branch?.key ?? message.id) : String(index);
  };
  const estimateRow = (index: number) =>
    rowEstimate(view.messages[index], group !== false);
  const turnStart = (index: number) => view.messages[index]?.role === "user";
  const newSinceOf = createNewSince();
  const newSince = $derived(newSinceOf(view.messages, { id: lastSeenId, at: lastSeenAt }));
  // The rows in view with their messages: a row whose message is gone leaves with it, rather than reading the message
  // as it goes, while the virtualizer still counts it.
  const inView = (rows: Pick<ConversationState, "rows">["rows"]) =>
    rows.flatMap(({ index }) => {
      const message = view.messages[index];
      return message ? [{ index, message }] : [];
    });
  const pick = (id: string) => {
    const text = starters && starterPrompt(starters, id);
    if (text) void view.actions.submit({ text }).catch(() => {});
  };
</script>

{#snippet row(message: ChatViewMessage<UI>, index: number)}
  <ChatRow
    {message}
    {index}
    actions={view.actions}
    {extensions}
    {tools}
    {dynamic}
    {data}
    {group}
    changes={rowChanges}
    {copy}
    since={index === newSince}
    {onFeedback}
    messageActions={messageActions as Snippet<[ChatViewMessage]> | undefined}
    messageFooter={messageFooter as Snippet<[ChatViewMessage]> | undefined}
    {usage}
  />
{/snippet}

<Conversation
  messageCount={view.messages.length}
  {virtualize}
  {rowKey}
  {estimateRow}
  turnStart={anchorTurns ? turnStart : undefined}
  {newSince}
  {controller}
  marks={finder ? marks : undefined}
  {...position}
  data-kind-chat=""
  {...props}
  >{#if header}<div data-chat-header="">{@render header()}</div>{/if}{#if finder}<ConversationSearch
      messages={searchMessages(view.messages)}
      conversation={controller}
      shortcut={finder.shortcut ?? "mod+f"}
      label={finder.label}
      onMarksChange={(indexes) => (marks = indexes)}
      {extensions}
    />{/if}<ConversationViewport>
    <ConversationContent>
      {#snippet children({ rows }: Pick<ConversationState, "rows">)}
      <ConversationEarlier />{#if virtualize}{#each inView(rows) as shown (shown.index)}{@render row(
              shown.message,
              shown.index,
            )}{/each}{:else}{#each view.messages as message, index (message.branch?.key ?? message.id)}{@render row(
            message,
            index,
          )}{/each}{/if}{#if showTitle || emptyDescription !== undefined || starters?.length}
        <ConversationEmpty
          >{#if showTitle}<ConversationEmptyTitle>{emptyTitle}</ConversationEmptyTitle
            >{/if}{#if emptyDescription !== undefined}<ConversationEmptyDescription
              >{emptyDescription}</ConversationEmptyDescription
            >{/if}{#if starters?.length}<Suggestion
                data-chat-starters=""
                label="Starters"
                layout="wrap"
                suggestions={starterItems(starters)}
                onPick={pick}
              />{/if}</ConversationEmpty
        >
      {/if}<ConversationSkeleton /><ConversationLoading /><ConversationError />
      {/snippet}
    </ConversationContent>
  </ConversationViewport
  ><ConversationJump />{#if finder}<ConversationMarks />{/if}{#if view.connection}<ConnectionStatus
      state={view.connection.state}
      resuming={view.connection.resuming}
      onRetry={retry}
    />{/if}
</Conversation>
