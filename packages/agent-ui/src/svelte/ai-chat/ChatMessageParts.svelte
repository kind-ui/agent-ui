<!--
  One message's parts: text as Markdown, reasoning as Reasoning, each tool call through its renderer or as a Tool, its
  files as Attachments before them and its sources as one Sources after them. Data parts render through `data`.
-->
<script lang="ts" generics="UI extends UIMessage">
  import type { Source } from "@kind-ui/agent-ui";
  import type { ChatViewPart } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import type { AttachmentItem } from "@kind-ui/agent-ui/core";
  import { Attachments } from "../attachments/index.js";
  import { Sources } from "../sources/index.js";
  import ChatPart from "./ChatPart.svelte";
  import type { ChatMessagePartsProps, UIMessage } from "./view.js";

  let { message, actions, tools, data }: ChatMessagePartsProps<UI> = $props();

  const parts = $derived(message.parts as ChatViewPart[]);
  const files = $derived(
    parts.flatMap((part): AttachmentItem[] =>
      part.type === "file" ? [{ id: part.id, name: part.name, mediaType: part.mediaType, url: part.url }] : [],
    ),
  );
  const sources = $derived(parts.flatMap((part): Source[] => (part.type === "source" ? [part.source] : [])));
</script>

{#if files.length > 0}<Attachments aria-label="Files" items={files} />{/if}{#each parts as part (part.id)}<ChatPart
    {part}
    {actions}
    tools={tools as ChatMessagePartsProps["tools"]}
    data={data as ChatMessagePartsProps["data"]}
  />{/each}{#if sources.length > 0}<Sources {sources} />{/if}
