<script module lang="ts">
  import { AI_CHAT_VARIANTS } from "../../shared/ai-chat.js";

  export const variants = AI_CHAT_VARIANTS;
</script>

<script lang="ts">
  import { Chat } from "@ai-sdk/svelte";
  import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
  import { untrack } from "svelte";
  import {
    ChatComposer,
    ChatConversation,
    defineToolRenderers,
    harnessTools,
    type DataRendererProps,
    type SnippetNode,
    type ToolRendererProps,
    type ToolRenderers,
  } from "../../../../src/svelte/ai-chat/index.js";
  import { fixtureChat, fixtureTools } from "../../shared/ai-chat.js";
  import type { FixtureMessage } from "../../shared/ai-sdk.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  const { handle: _, view, send, transport, harness: coding, ...init } = untrack(() => fixtureChat(variant));
  const harness = harnessTools();
  const chat = new Chat<FixtureMessage>({
    ...init,
    // The chat hands its transport the `$state` messages, which the in-process agent's `structuredClone` of an
    // approved tool's input refuses; over HTTP they're serialized anyway.
    transport: {
      sendMessages: (options) =>
        transport.sendMessages({ ...options, messages: $state.snapshot(options.messages) as FixtureMessage[] }),
      reconnectToStream: (options) => transport.reconnectToStream(options),
    },
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  const shared = fixtureTools<SnippetNode>();
  const tools = defineToolRenderers<FixtureMessage>()({
    ...shared,
    get_weather: { ...shared.get_weather, output: weather },
    lookup_user: { render: user },
    pick_color: { render: color },
  });
  const data = { forecast };
  const shownTools: ToolRenderers<FixtureMessage, SnippetNode> = coding ? harness.tools : tools;
</script>

{#snippet weather({ output }: ToolRendererProps<FixtureMessage, "get_weather">)}{#if output}<p data-weather=""
    >{`${output.sky}, ${output.temperature} °C`}</p
  >{/if}{/snippet}

{#snippet forecast({ data }: DataRendererProps<{ city: string; temperature: number }>)}<p data-forecast=""
  >{`${data.city}, ${data.temperature} °C`}</p
>{/snippet}

{#snippet color({ output, answer }: ToolRendererProps<FixtureMessage, "pick_color">)}{#if output}<p data-color=""
    >Picked {output.color}</p
  >{:else}<button type="button" onclick={() => void answer({ color: "teal" })}>Pick teal</button>{/if}{/snippet}

{#snippet user({ input, output }: ToolRendererProps<FixtureMessage, "lookup_user">)}<p data-user-card=""
  >{output ? output.name : `Looking up ${input.email ?? ""}`}</p
>{/snippet}

<div class="m-4 flex h-[32rem] w-[36rem] flex-col gap-3">
  <ChatConversation
    {chat}
    tools={shownTools}
    dynamic={coding ? harness.dynamic : undefined}
    {data}
    approvals={view.approvals}
    group={view.group}
    branches={view.branches}
    connection={view.connection}
    aria-label="Chat"
    emptyTitle="Ask anything"
    class="min-h-0 flex-1"
  /><ChatComposer {chat} {...send} aria-label="Message" placeholder="Ask anything" />
</div>
