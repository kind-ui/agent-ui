<script lang="ts">
  import type { ChatActions, ChatChanges, ChatViewMessage } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { messageText, streams, usageText } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
  import type { FeedbackRating } from "@kind-ui/agent-ui/core";
  import type { Snippet } from "svelte";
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
    MessageOutcome,
    MessageRegenerate,
    MessageToolbar,
  } from "../message/index.js";
  import ChatMessageParts from "./ChatMessageParts.svelte";
  import ChatTurnChanges from "./ChatTurnChanges.svelte";
  import type { ChatMessagePartsProps } from "./view.js";

  let {
    message,
    index,
    actions,
    extensions,
    tools,
    dynamic,
    data,
    group,
    changes,
    copy,
    onFeedback,
    messageActions,
    messageFooter,
    usage,
    since,
  }: {
    message: ChatViewMessage;
    index: number;
    actions: ChatActions;
    changes: ChatChanges | undefined;
    copy: boolean;
    onFeedback: ((messageId: string, rating: FeedbackRating) => void) | undefined;
    messageActions: Snippet<[ChatViewMessage]> | undefined;
    messageFooter: Snippet<[ChatViewMessage]> | undefined;
    usage: boolean;
    /** Whether the message is the first new since the reader's last visit. */
    since: boolean;
  } & Pick<ChatMessagePartsProps, "extensions" | "tools" | "dynamic" | "data" | "group"> = $props();

  const retry = () => actions.retry(message.id);
  const resend = () => actions.resend(message.id);
  const switchBranch = (at: number) => void actions.switchBranch(message.id, at);
  const edit = (text: string) => void actions.edit(message.id, text).catch(() => {});
  const regenerate = () => void actions.regenerate(message.id).catch(() => {});
  const rate = (rating: FeedbackRating) => onFeedback?.(message.id, rating);
  const user = $derived(message.role === "user");
  const revisable = $derived(message.revisable === true);
  const feedback = $derived(!user && onFeedback !== undefined);
  // Actions show once the message settles, so a streamed chunk renders none of them.
  const hasTools = $derived(
    !streams(message) && (revisable || copy || feedback || messageActions !== undefined),
  );
  const spent = $derived(usage && !user && !streams(message) ? usageText(message.summary ?? {}) : undefined);
</script>

<ConversationRow value={message.branch?.key ?? message.id} {index}
  >{#if since}<ConversationNewSince {index} />{/if}
  <Message
    aria-label={user ? "Your message" : "Assistant message"}
    messageRole={message.role}
    status={message.status}
    error={message.error?.message}
    onRetry={retry}
    delivery={message.delivery}
    onResend={message.delivery === "not-sent" ? resend : undefined}
    text={messageText(message)}
    branchIndex={message.branch?.index}
    branchCount={message.branch?.count}
    branchDisabled={message.branch?.disabled}
    onBranchChange={revisable ? switchBranch : undefined}
    onEdit={revisable && user ? edit : undefined}
    onRegenerate={revisable && !user ? regenerate : undefined}
    ><MessageContent><ChatMessageParts {message} {actions} {extensions} {tools} {dynamic} {data} {group} /></MessageContent
    >{#if !user && changes && !streams(message)}{#key message.id}<ChatTurnChanges {message} {tools} {dynamic} {changes} />{/key}{/if}{#if revisable &&
      user}<MessageEditor />{/if}{#if spent}<p data-chat-usage="">{spent}</p
      >{/if}{#if hasTools}<MessageToolbar
        >{#if revisable}<MessageBranch
            ><MessageBranchPrevious /><MessageBranchLabel /><MessageBranchNext /></MessageBranch
          >{/if}<KindToolbar aria-label="Message actions"
          >{#if copy}<MessageCopy><KindToolbarButton aria-label="Copy" /></MessageCopy
            >{/if}{#if revisable}{#if user}<MessageEdit><KindToolbarButton aria-label="Edit" /></MessageEdit
              >{:else}<MessageRegenerate
                >{#snippet children(props: Record<string, unknown>)}<KindToolbarButton
                    {...props}
                    aria-label="Regenerate"
                  />{/snippet}</MessageRegenerate
              >{/if}{/if}{#if messageActions}{@render messageActions(message)}{/if}</KindToolbar
        >{#if feedback}<Feedback label="Rate this answer" onRatingChange={rate} />{/if}</MessageToolbar
      >{/if}{#if messageFooter}{@render messageFooter(message)}{/if}<MessageDelivery /><MessageOutcome /></Message
  >
</ConversationRow>
