<!--
  One message's parts: text as Markdown, reasoning as Reasoning, each tool call through its renderer or as a Tool, its
  files as Attachments before them and its sources as one Sources after them. Data parts render through `data`.
-->
<script lang="ts" generics="UI extends UIMessage">
  import type { ChatViewPart } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { streams } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
  import ChatParts from "./ChatParts.svelte";
  import type { ChatMessagePartsProps, UIMessage } from "./view.js";

  let { message, actions, extensions, markdownComponents, tools, dynamic, data, group }: ChatMessagePartsProps<UI> = $props();
</script>

<ChatParts
  parts={message.parts as ChatViewPart[]}
  {actions}
  {extensions}
  {markdownComponents}
  tools={tools as ChatMessagePartsProps["tools"]}
  {dynamic}
  data={data as ChatMessagePartsProps["data"]}
  summary={group === false ? undefined : message.summary}
  {group}
  live={streams(message)}
  artifacts
/>
