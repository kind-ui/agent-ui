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
    chatMarkdown,
    chatTurnPreview,
    createMinimapTurnStart,
    chatViewFor,
    createNewSince,
    createSearchMessages,
    EMPTY_TITLE,
    editNote,
    followUpsOf,
    rowEstimate,
  } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
  import {
    type ConversationState,
    createConversationController,
    createSpeechSynthesis,
    downloadText,
  } from "@kind-ui/agent-ui/core";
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
  import ChatRow from "./ChatRow.svelte";
  import ChatStartersRow from "./ChatStartersRow.svelte";
  import { useChatView } from "./chat-view.svelte.js";
  import type { ChatConversationProps, UIMessage } from "./view.js";

  let {
    chat,
    extensions,
    markdownComponents,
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
    usage = false,
    header,
    emptyTitle = EMPTY_TITLE,
    emptyDescription,
    starters,
    followUps,
    virtualize = true,
    search = true,
    positionKey,
    anchorTurns = true,
    turnPreview,
    rewind = false,
    announceActivity = false,
    lastSeenAt,
    lastSeenId,
    controller: hostController,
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
  const turnsOf = createMinimapTurnStart();
  const minimapTurnStart = $derived(props.minimap ? turnsOf(view.messages) : undefined);
  const defaultTurnPreview = (index: number) => chatTurnPreview(view.messages, index);
  // The rows in view with their messages: a row whose message is gone leaves with it, rather than reading the message
  // as it goes, while the virtualizer still counts it.
  const inView = (rows: Pick<ConversationState, "rows">["rows"]) =>
    rows.flatMap(({ index }) => {
      const message = view.messages[index];
      return message ? [{ index, message }] : [];
    });
  const newSinceOf = createNewSince();
  const newSince = $derived(newSinceOf(view.messages, { id: lastSeenId, at: lastSeenAt }));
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

{#snippet row(message: ChatViewMessage<UI>, index: number)}
  <ChatRow
    {message}
    {index}
    followUps={message === last && offered?.length ? offered : undefined}
    editNote={message.role === "user" && message.revisable
      ? () => editNote(view.messages, message.id, versions !== undefined)
      : undefined}
    actions={view.actions}
    {extensions}
    {markdownComponents}
    {tools}
    {dynamic}
    {data}
    {group}
    changes={rowChanges}
    {copy}
    {actionsVisibility}
    speech={message.role === "user" ? undefined : speech}
    {downloadChat}
    since={index === newSince}
    later={rewind && message.role === "user" && message.revisable
      ? Math.max(0, view.messages.length - 1 - index)
      : undefined}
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
  {minimapTurnStart}
  turnPreview={turnPreview ?? defaultTurnPreview}
  activity={announceActivity ? {
    thread: chat.id,
    status: view.activityStatus,
  } : undefined}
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
            >{/if}{#if starters?.length}<ChatStartersRow
                {starters}
                actions={view.actions}
              />{/if}</ConversationEmpty
        >
      {/if}<ConversationSkeleton /><ConversationLoading /><ConversationError />
      {/snippet}
    </ConversationContent>
  </ConversationViewport
  ><ConversationJump />{#if finder || props.turnMarks?.length || props.minimap}<ConversationMarks />{/if}{#if view.connection}<ConnectionStatus
      state={view.connection.state}
      resuming={view.connection.resuming}
      onRetry={retry}
    />{/if}
</Conversation>
