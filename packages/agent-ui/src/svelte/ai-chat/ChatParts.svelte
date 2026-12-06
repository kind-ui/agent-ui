<script lang="ts">
  import type { Source } from "@kind-ui/agent-ui";
  import type { ChatActions, ChatViewPart } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import type { AttachmentItem } from "@kind-ui/agent-ui/core";
  import { Attachments } from "../attachments/index.js";
  import { Sources } from "../sources/index.js";
  import ChatPart from "./ChatPart.svelte";
  import type { ChatMessagePartsProps } from "./view.js";

  let {
    parts,
    actions,
    tools,
    dynamic,
    data,
  }: { parts: ChatViewPart[]; actions: ChatActions } & Pick<ChatMessagePartsProps, "tools" | "dynamic" | "data"> =
    $props();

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
    {tools}
    {dynamic}
    {data}
  />{/each}{#if sources.length > 0}<Sources {sources} />{/if}
