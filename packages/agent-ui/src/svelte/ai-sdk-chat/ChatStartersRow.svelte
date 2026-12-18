<!-- Prompts a press sends: the starters while the chat is empty, or the follow-ups under the last answer. -->
<script lang="ts">
  import type { ChatActions, ChatStarters } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { starterItems, starterPrompt } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
  import { Suggestion } from "../suggestion/index.js";

  let { starters, actions, followUps = false }: { starters: ChatStarters; actions: ChatActions; followUps?: boolean } =
    $props();

  const pick = (id: string) => {
    const text = starterPrompt(starters, id);
    if (text) void actions.submit({ text }).catch(() => {});
  };
</script>

<Suggestion
  {...followUps ? { "data-chat-follow-ups": "" } : { "data-chat-starters": "" }}
  label={followUps ? "Follow-ups" : "Starters"}
  layout="wrap"
  suggestions={starterItems(starters)}
  onPick={pick}
/>
