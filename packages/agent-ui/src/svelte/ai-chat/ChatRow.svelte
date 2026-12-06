<script lang="ts">
  import type { ChatActions, ChatViewMessage } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { ConversationRow } from "../conversation/index.js";
  import { Message, MessageContent, MessageDelivery, MessageOutcome } from "../message/index.js";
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
</script>

<ConversationRow value={message.id} {index}>
  <Message
    aria-label={message.role === "user" ? "Your message" : "Assistant message"}
    messageRole={message.role}
    status={message.status}
    error={message.error?.message}
    onRetry={retry}
    delivery={message.delivery}
    onResend={message.delivery === "not-sent" ? resend : undefined}
    ><MessageContent><ChatMessageParts {message} {actions} {tools} {dynamic} {data} {group} /></MessageContent><MessageDelivery /><MessageOutcome /></Message
  >
</ConversationRow>
