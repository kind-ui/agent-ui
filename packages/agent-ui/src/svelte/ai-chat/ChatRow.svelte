<script lang="ts">
  import { type ChatActions, type ChatViewMessage, messageText } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { ConversationRow } from "../conversation/index.js";
  import { KindToolbar, KindToolbarButton } from "../internal/toolbar/index.js";
  import {
    Message,
    MessageBranch,
    MessageBranchLabel,
    MessageBranchNext,
    MessageBranchPrevious,
    MessageContent,
    MessageDelivery,
    MessageEdit,
    MessageEditor,
    MessageOutcome,
    MessageRegenerate,
    MessageToolbar,
  } from "../message/index.js";
  import ChatMessageParts from "./ChatMessageParts.svelte";
  import type { ChatMessagePartsProps } from "./view.js";

  let {
    message,
    index,
    actions,
    tools,
    dynamic,
    data,
    group,
  }: { message: ChatViewMessage; index: number; actions: ChatActions } & Pick<
    ChatMessagePartsProps,
    "tools" | "dynamic" | "data" | "group"
  > = $props();

  const retry = () => actions.retry(message.id);
  const resend = () => actions.resend(message.id);
  const switchBranch = (at: number) => void actions.switchBranch(message.id, at);
  const edit = (text: string) => void actions.edit(message.id, text).catch(() => {});
  const regenerate = () => void actions.regenerate(message.id).catch(() => {});
  const user = $derived(message.role === "user");
  const revisable = $derived(message.revisable === true);
  const text = $derived(revisable ? messageText(message) : undefined);
</script>

<ConversationRow value={message.branch?.key ?? message.id} {index}>
  <Message
    aria-label={user ? "Your message" : "Assistant message"}
    messageRole={message.role}
    status={message.status}
    error={message.error?.message}
    onRetry={retry}
    delivery={message.delivery}
    onResend={message.delivery === "not-sent" ? resend : undefined}
    {text}
    branchIndex={message.branch?.index}
    branchCount={message.branch?.count}
    branchDisabled={message.branch?.disabled}
    onBranchChange={revisable ? switchBranch : undefined}
    onEdit={revisable && user ? edit : undefined}
    onRegenerate={revisable && !user ? regenerate : undefined}
    ><MessageContent><ChatMessageParts {message} {actions} {tools} {dynamic} {data} {group} /></MessageContent
    >{#if revisable}{#if user}<MessageEditor />{/if}<MessageToolbar
        ><MessageBranch><MessageBranchPrevious /><MessageBranchLabel /><MessageBranchNext /></MessageBranch
        ><KindToolbar aria-label="Message actions"
          >{#if user}<MessageEdit><KindToolbarButton aria-label="Edit" /></MessageEdit
            >{:else}<MessageRegenerate
              >{#snippet children(props: Record<string, unknown>)}<KindToolbarButton
                  {...props}
                  aria-label="Regenerate"
                />{/snippet}</MessageRegenerate
            >{/if}</KindToolbar
        ></MessageToolbar
      >{/if}<MessageDelivery /><MessageOutcome /></Message
  >
</ConversationRow>
