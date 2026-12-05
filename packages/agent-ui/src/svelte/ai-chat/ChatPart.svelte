<script lang="ts">
  import type { ChatActions, ChatViewPart } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { Markdown } from "../markdown/index.js";
  import { Reasoning } from "../reasoning/index.js";
  import { Tool } from "../tool/index.js";

  let { part, actions }: { part: ChatViewPart; actions: ChatActions } = $props();

  const approval = $derived(part.type === "step" && part.step.kind === "tool" ? part.step.call.approval : undefined);
  const approve = (decision: { reason?: string }) => approval && actions.approve(approval, decision);
  const deny = (decision: { reason?: string }) => approval && actions.deny(approval, decision);
  const tool = $derived(part.type === "step" && part.step.kind === "tool" ? part.step : undefined);
  const always = (decision: { reason?: string }) => approval && actions.alwaysAllow(approval, decision);
</script>

{#if part.type === "text"}<Markdown source={part.text} streaming={part.state === "streaming"} />{:else if part.type === "reasoning"}<Reasoning
    status={part.state === "streaming" ? "running" : "complete"}
    text={part.text}
  />{:else if part.type === "step" && part.step.kind === "tool"}<Tool
    call={part.step.call}
    error={part.step.error}
    onApprove={approve}
    onDeny={deny}
    onAlwaysAllow={tool?.alwaysScope ? always : undefined}
    alwaysTarget={tool?.call.name}
    alwaysScope={tool?.alwaysScope}
  />{/if}
