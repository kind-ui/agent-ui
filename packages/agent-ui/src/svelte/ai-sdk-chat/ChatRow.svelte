<script lang="ts">
  import type {
    ChatActions,
    ChatChanges,
    ChatStarters,
    ChatViewMessage,
    ChatViewPart,
  } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { messageText, streams, usageText } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
  import {
    type CheckpointScope,
    type FeedbackRating,
    type MessageActionsVisibility,
    type SpeechOutput,
    searchText,
  } from "@kind-ui/agent-ui/core";
  import type { Snippet } from "svelte";
  import { Attachments } from "../attachments/index.js";
  import { Checkpoint } from "../checkpoint/index.js";
  import { ConversationNewSince, ConversationRow } from "../conversation/index.js";
  import { Feedback } from "../feedback/index.js";
  import { KindToolbar, KindToolbarButton } from "../internal/toolbar/index.js";
  import {
    Message,
    MessageBranch,
    MessageBranchLabel,
    MessageBranchNext,
    MessageBranchPrevious,
    MessageContent,
    MessageCopy,
    MessageDelivery,
    MessageEdit,
    MessageEditor,
    MessageMore,
    MessageOutcome,
    MessageReadAloud,
    MessageRegenerate,
    MessageToolbar,
  } from "../message/index.js";
  import ChatParts from "./ChatParts.svelte";
  import ChatStartersRow from "./ChatStartersRow.svelte";
  import ChatTurnChanges from "./ChatTurnChanges.svelte";
  import { type ChatMessagePartsProps, fileItems } from "./view.js";

  let {
    message,
    index,
    editNote,
    followUps,
    actions,
    extensions,
    markdownComponents,
    tools,
    dynamic,
    data,
    group,
    changes,
    copy,
    actionsVisibility,
    speech,
    downloadChat,
    onFeedback,
    messageActions,
    messageFooter,
    since,
    later,
    usage,
  }: {
    message: ChatViewMessage;
    index: number;
    /** Read as an edit starts, so a new message doesn't update every row. */
    editNote: (() => string | undefined) | undefined;
    followUps: ChatStarters | undefined;
    actions: ChatActions;
    changes: ChatChanges | undefined;
    copy: boolean;
    actionsVisibility: MessageActionsVisibility | undefined;
    speech: SpeechOutput | undefined;
    downloadChat: () => void;
    onFeedback: ((messageId: string, rating: FeedbackRating) => void) | undefined;
    messageActions: Snippet<[ChatViewMessage]> | undefined;
    messageFooter: Snippet<[ChatViewMessage]> | undefined;
    /** Whether the message is the first new since the reader's last visit. */
    since: boolean;
    /** With `rewind`, how many messages came after this one, which restoring its checkpoint removes. */
    later: number | undefined;
    usage: boolean;
  } & Pick<ChatMessagePartsProps, "extensions" | "markdownComponents" | "tools" | "dynamic" | "data" | "group"> = $props();

  const retry = () => actions.retry(message.id);
  const rewind = () => actions.rewind(message.id);
  const resend = () => actions.resend(message.id);
  const switchBranch = (at: number) => void actions.switchBranch(message.id, at);
  const edit = (text: string) => void actions.edit(message.id, text).catch(() => {});
  const regenerate = () => void actions.regenerate(message.id).catch(() => {});
  const rate = (rating: FeedbackRating) => onFeedback?.(message.id, rating);
  const REWIND_SCOPES: CheckpointScope[] = ["conversation"];
  const user = $derived(message.role === "user");
  const files = $derived(user ? fileItems(message.parts as ChatViewPart[]) : []);
  const revisable = $derived(message.revisable === true);
  const feedback = $derived(!user && onFeedback !== undefined);
  const markdown = $derived(messageText(message));
  // Actions show once the message settles, so a streamed chunk renders none of them. More always has Download chat.
  const hasTools = $derived(!streams(message));
  const spent = $derived(usage && !user && !streams(message) ? usageText(message.summary ?? {}) : undefined);
</script>

<ConversationRow value={message.branch?.key ?? message.id} {index}
  >{#if since}<ConversationNewSince {index} />{/if}{#if later !== undefined}<Checkpoint
      data-chat-checkpoint=""
      scopes={REWIND_SCOPES}
      laterMessages={later}
      restoreText={markdown}
      onRestore={rewind}
    />{/if}<Message
    aria-label={user ? "Your message" : "Assistant message"}
    messageRole={message.role}
    status={message.status}
    error={message.error?.message}
    onRetry={retry}
    delivery={message.delivery}
    onResend={message.delivery === "not-sent" ? resend : undefined}
    text={markdown === undefined || user ? markdown : searchText(markdown)}
    markdown={markdown || undefined}
    onDownloadChat={downloadChat}
    {actionsVisibility}
    {speech}
    {editNote}
    branchIndex={message.branch?.index}
    branchCount={message.branch?.count}
    branchDisabled={message.branch?.disabled}
    onBranchChange={revisable ? switchBranch : undefined}
    onEdit={revisable && user ? edit : undefined}
    onRegenerate={revisable && !user ? regenerate : undefined}
    ><!-- A person's files sit above their bubble, so they stay in view while it's edited, and go with the edit. -->{#if files.length > 0}<Attachments
        data-chat-files=""
        aria-label="Files"
        items={files}
      />{/if}<MessageContent
      ><ChatParts
        parts={message.parts as ChatViewPart[]}
        {actions}
        {extensions}
        {markdownComponents}
        {tools}
        {dynamic}
        {data}
        summary={group === false ? undefined : message.summary}
        {group}
        live={streams(message)}
        files={!user}
        artifacts
      /></MessageContent
    >{#if !user && changes && !streams(message)}{#key message.id}<ChatTurnChanges {message} {tools} {dynamic} {changes} />{/key}{/if}{#if revisable &&
      user}<MessageEditor />{/if}{#if spent}<p data-chat-usage="">{spent}</p
      >{/if}{#if hasTools}<MessageToolbar
        >{#if revisable}<MessageBranch
            ><MessageBranchPrevious /><MessageBranchLabel /><MessageBranchNext /></MessageBranch
          >{/if}<KindToolbar aria-label="Message actions"
          >{#if copy}<MessageCopy><KindToolbarButton aria-label="Copy" /></MessageCopy
            >{/if}{#if !user && speech}<MessageReadAloud />{/if}{#if revisable}{#if user}<MessageEdit><KindToolbarButton aria-label="Edit" /></MessageEdit
              >{:else}<MessageRegenerate
                >{#snippet children(props: Record<string, unknown>)}<KindToolbarButton
                    {...props}
                    aria-label="Regenerate"
                  />{/snippet}</MessageRegenerate
              >{/if}{/if}<MessageMore
              >{#snippet children(props: Record<string, unknown>)}<KindToolbarButton
                  {...props}
                  aria-label="More actions"
                />{/snippet}</MessageMore
            >{#if messageActions}{@render messageActions(message)}{/if}</KindToolbar
        >{#if feedback}<Feedback label="Rate this answer" onRatingChange={rate} />{/if}</MessageToolbar
      >{/if}{#if messageFooter}{@render messageFooter(message)}{/if}<MessageDelivery /><MessageOutcome /></Message
  >{#if followUps}<ChatStartersRow starters={followUps} {actions} followUps />{/if}
</ConversationRow>
