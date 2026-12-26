<script module lang="ts">
  import { AI_CHAT_VARIANTS } from "../../shared/ai-sdk-chat.js";

  export const variants = AI_CHAT_VARIANTS;
</script>

<script lang="ts">
  import { Chat } from "@ai-sdk/svelte";
  import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
  import type { ChatViewMessage } from "@kind-ui/agent-ui/adapters/ai-sdk";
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
  } from "../../../../src/svelte/ai-sdk-chat/index.js";
  import { ApprovalMode } from "../../../../src/svelte/approval-mode/index.js";
  import { ContextBar } from "../../../../src/svelte/context-bar/index.js";
  import { ModelControl } from "../../../../src/svelte/model-control/index.js";
  import { KindToolbarButton } from "../../../../src/svelte/internal/toolbar/index.js";
  import { fixtureChat, fixtureTools } from "../../shared/ai-sdk-chat.js";
  import type { FixtureMessage } from "../../shared/ai-sdk.js";
  import HostKeys from "./markdown/HostKeys.svelte";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  const { handle: _, view, send, controls: hosted, transport, harness: coding, ...init } = untrack(() => fixtureChat(variant));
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
    get_weather: { ...shared.get_weather, output: weather, artifact: weatherCard },
    lookup_user: { render: user },
    pick_color: { render: color },
  });
  const data = { forecast };
  const shownTools: ToolRenderers<FixtureMessage, SnippetNode> = coding ? harness.tools : tools;
  const extras = view.starters
    ? {
        starters: view.starters,
        onFeedback: view.onFeedback,
        messageActions: shareAction,
        messageFooter: footer,
        header: title,
      }
    : { emptyTitle: "Ask anything" };
</script>

{#snippet weather({ output }: ToolRendererProps<FixtureMessage, "get_weather">)}{#if output}<p data-weather=""
    >{`${output.sky}, ${output.temperature} °C`}</p
  >{/if}{/snippet}

{#snippet weatherCard({ output }: ToolRendererProps<FixtureMessage, "get_weather">)}{#if output}<p data-weather-card=""
    >{`Forecast card: ${output.city}`}</p
  >{/if}{/snippet}

<!-- The `defaults` variant's additions. -->
{#snippet shareAction()}<KindToolbarButton aria-label="Share" />{/snippet}

{#snippet footer(message: ChatViewMessage<FixtureMessage>)}{#if message.role === "assistant"}<p data-message-footer=""
    >{`Footer of ${message.id}`}</p
  >{/if}{/snippet}

{#snippet title()}<h2 data-chat-title="">Sign in fix</h2>{/snippet}

{#snippet forecast({ data }: DataRendererProps<{ city: string; temperature: number }>)}<p data-forecast=""
  >{`${data.city}, ${data.temperature} °C`}</p
>{/snippet}

{#snippet color({ output, answer }: ToolRendererProps<FixtureMessage, "pick_color">)}{#if output}<p data-color=""
    >Picked {output.color}</p
  >{:else}<button type="button" onclick={() => void answer({ color: "teal" })}>Pick teal</button>{/if}{/snippet}

{#snippet user({ input, output }: ToolRendererProps<FixtureMessage, "lookup_user">)}<p data-user-card=""
  >{output ? output.name : `Looking up ${input.email ?? ""}`}</p
>{/snippet}

<!-- `defaults` is wide, to show the reading width. -->
<div class="m-4 flex h-[32rem] flex-col gap-3 {view.starters ? 'w-[min(64rem,calc(100vw-2rem))]' : 'w-[36rem]'}">
  <ChatConversation
    announceActivity={variant === "activity"}
    {chat}
    tools={shownTools}
    dynamic={coding ? harness.dynamic : undefined}
    {data}
    approvals={view.approvals}
    group={view.group}
    branches={view.branches}
    virtualize={view.virtualize}
    search={view.search}
    usage={coding ? harness.usage : view.usage}
    extensions={view.extensions}
    markdownComponents={view.extensions && { inlineCode: HostKeys }}
    connection={view.connection}
    lastSeenId={view.lastSeenId}
    minimap={view.minimap}
    rewind={view.rewind}
    onLoadEarlier={view.beginning ? () => {} : undefined}
    hasEarlier={!view.beginning}
    changes={view.changes}
    actionsVisibility={view.actionsVisibility}
    followUps={view.followUps}
    readAloud={view.readAloud}
    aria-label="Chat"
    {...extras}
    class="min-h-0 flex-1"
  />{#if variant === "composer"}<ChatComposer {chat} {...send} aria-label="Message" placeholder="Ask anything">
      {#snippet above()}<ContextBar label="Attached context" chips={[]} />{/snippet}
      {#snippet controls()}<ModelControl
          models={hosted.models}
          levels={hosted.levels}
          defaultModel={hosted.initial.model}
          defaultEffort={hosted.initial.effort}
          onModelChange={hosted.change("model")}
          onEffortChange={hosted.change("effort")}
        /><ApprovalMode defaultValue={hosted.initial.mode} onValueChange={hosted.change("mode")} />{/snippet}
    </ChatComposer>{:else}<ChatComposer {chat} {...send} aria-label="Message" placeholder="Ask anything" />{/if}
</div>
