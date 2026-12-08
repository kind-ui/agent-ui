<script lang="ts">
  import type { Source } from "@kind-ui/agent-ui";
  import {
    type ChatActions,
    type ChatViewPart,
    type TurnSummary,
    workParts,
  } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import type { AttachmentItem } from "@kind-ui/agent-ui/core";
  import { Attachments } from "../attachments/index.js";
  import { Sources } from "../sources/index.js";
  import { StepGroup } from "../step-group/index.js";
  import ChatPart from "./ChatPart.svelte";
  import type { ChatMessagePartsProps } from "./view.js";

  let {
    parts,
    actions,
    tools,
    dynamic,
    data,
    summary,
    group,
    live = false,
  }: { parts: ChatViewPart[]; actions: ChatActions; summary?: TurnSummary | undefined; live?: boolean } & Pick<
    ChatMessagePartsProps,
    "tools" | "dynamic" | "data" | "group"
  > = $props();

  const files = $derived(
    parts.flatMap((part): AttachmentItem[] =>
      part.type === "file" ? [{ id: part.id, name: part.name, mediaType: part.mediaType, url: part.url }] : [],
    ),
  );
  const sources = $derived(parts.flatMap((part): Source[] => (part.type === "source" ? [part.source] : [])));
  const split = $derived(summary ? workParts(parts, live) : { work: [], after: parts });
  const groupProps = $derived(typeof group === "object" ? group : {});
</script>

{#if files.length > 0}<Attachments aria-label="Files" items={files} />{/if}{#if summary && split.work.length > 0}<StepGroup
    status={summary.status}
    items={summary.items}
    kinds={summary.kinds}
    durationSeconds={summary.durationSeconds}
    {...groupProps}
    >{#each split.work as part (part.id)}<ChatPart {part} {actions} {tools} {dynamic} {data} />{/each}</StepGroup
  >{/if}{#each split.after as part (part.id)}<ChatPart
    {part}
    {actions}
    {tools}
    {dynamic}
    {data}
  />{/each}{#if sources.length > 0}<Sources {sources} />{/if}
