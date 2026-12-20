<script lang="ts">
  import type { Source } from "@kind-ui/agent-ui";
  import type { ChatActions, ChatViewPart, TurnSummary } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import {
    artifactsOf,
    chatGroup,
    toolRendererProps,
    workParts,
  } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
  import type { AttachmentItem } from "@kind-ui/agent-ui/core";
  import { Attachments } from "../attachments/index.js";
  import { Sources } from "../sources/index.js";
  import { StepGroup } from "../step-group/index.js";
  import ChatPart from "./ChatPart.svelte";
  import type { ChatMessagePartsProps } from "./view.js";

  let {
    parts,
    actions,
    extensions,
    tools,
    dynamic,
    data,
    summary,
    group,
    live = false,
    artifacts = false,
  }: {
    parts: ChatViewPart[];
    actions: ChatActions;
    summary?: TurnSummary | undefined;
    live?: boolean;
    artifacts?: boolean;
  } & Pick<
    ChatMessagePartsProps,
    "extensions" | "tools" | "dynamic" | "data" | "group"
  > = $props();

  const files = $derived(
    parts.flatMap((part): AttachmentItem[] =>
      part.type === "file" ? [{ id: part.id, name: part.name, mediaType: part.mediaType, url: part.url }] : [],
    ),
  );
  const sources = $derived(parts.flatMap((part): Source[] => (part.type === "source" ? [part.source] : [])));
  const split = $derived(summary ? workParts(parts, live) : { work: [], after: parts });
  const groupProps = $derived(chatGroup(group));
  const made = $derived(artifacts ? artifactsOf(parts, { tools, dynamic }) : []);
</script>

{#if files.length > 0}<Attachments aria-label="Files" items={files} />{/if}{#if summary && split.work.length > 0}<StepGroup
    status={summary.status}
    items={summary.items}
    kinds={summary.kinds}
    durationSeconds={summary.durationSeconds}
    {...groupProps}
    >{#each split.work as part (part.id)}<ChatPart {part} {actions} {extensions} {tools} {dynamic} {data} />{/each}</StepGroup
  >{/if}{#each split.after as part (part.id)}<ChatPart
    {part}
    {actions}
    {extensions}
    {tools}
    {dynamic}
    {data}
  />{/each}{#each made as { step, renderer } (step.call.toolCallId)}<div data-chat-artifact=""
    >{@render renderer.artifact?.(toolRendererProps(step, actions))}</div
  >{/each}{#if sources.length > 0}<Sources {sources} />{/if}
