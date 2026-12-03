<script lang="ts">
  import type { ChatActions, ChatViewMessage } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { ConversationRow } from "../conversation/index.js";
  import { Message, MessageContent, MessageOutcome } from "../message/index.js";
  import ChatMessageParts from "./ChatMessageParts.svelte";
  import type { ChatMessagePartsProps } from "./view.js";

  let {
    message,
    index,
    actions,
    tools,
    data,
  }: { message: ChatViewMessage; index: number; actions: ChatActions } & Pick<
    ChatMessagePartsProps,
    "tools" | "data"
  > = $props();

  const retry = () => actions.retry(message.id);
</script>

<ConversationRow value={message.id} {index}>
  <Message
    aria-label={message.role === "user" ? "Your message" : "Assistant message"}
    messageRole={message.role}
    status={message.status}
    error={message.error?.message}
    onRetry={retry}
    ><MessageContent><ChatMessageParts {message} {actions} {tools} {data} /></MessageContent><MessageOutcome /></Message
  >
</ConversationRow>
