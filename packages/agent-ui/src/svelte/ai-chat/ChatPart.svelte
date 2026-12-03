<script lang="ts">
  import {
    type ChatActions,
    type ChatViewPart,
    type DiffToolMap,
    diffFiles,
    type TerminalToolMap,
    terminalProps,
    toolRendererProps,
  } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { Diff } from "../diff/index.js";
  import { Markdown } from "../markdown/index.js";
  import { Reasoning } from "../reasoning/index.js";
  import { Terminal } from "../terminal/index.js";
  import {
    Tool,
    ToolApproval,
    ToolContent,
    ToolError,
    ToolIcon,
    ToolInput,
    ToolMeta,
    ToolOutput,
    ToolTitle,
    ToolTrigger,
  } from "../tool/index.js";
  import type { ChatMessagePartsProps } from "./view.js";

  let {
    part,
    actions,
    tools,
    data,
  }: { part: ChatViewPart; actions: ChatActions } & Pick<ChatMessagePartsProps, "tools" | "data"> = $props();

  const step = $derived(part.type === "step" && part.step.kind === "tool" ? part.step : undefined);
  const approval = $derived(step?.call.approval);
  const renderer = $derived(step && tools?.[step.call.name]);
  const given = $derived(step && toolRendererProps(step, actions));
  const dataRenderer = $derived(
    part.type === "data" && data && Object.hasOwn(data, part.name) ? data[part.name] : undefined,
  );
  const approve = (decision: { reason?: string }) => approval && actions.approve(approval, decision);
  const deny = (decision: { reason?: string }) => approval && actions.deny(approval, decision);
  const always = (decision: { reason?: string }) => approval && actions.alwaysAllow(approval, decision);
</script>

{#if part.type === "text"}<Markdown source={part.text} streaming={part.state === "streaming"} />{:else if part.type === "reasoning"}<Reasoning
    status={part.state === "streaming" ? "running" : "complete"}
    text={part.text}
  />{:else if part.type === "data"}{#if dataRenderer}{@render dataRenderer({ id: part.id, data: part.data })}{/if}{:else if step && given}{#if renderer?.render}{@render renderer.render(given)}{:else if renderer?.terminal}<Terminal
      {...terminalProps(renderer.terminal as TerminalToolMap, step, step.error)}
      {approval}
      onApprove={approve}
      onDeny={deny}
      onAlwaysAllow={step.alwaysScope ? always : undefined}
      alwaysTarget={step.call.name}
      alwaysScope={step.alwaysScope}
      risk={renderer.risk}
      riskText={renderer.riskText}
    />{:else if renderer?.output || renderer?.diff}<Tool
      call={step.call}
      error={step.error}
      onApprove={approve}
      onDeny={deny}
      onAlwaysAllow={step.alwaysScope ? always : undefined}
      alwaysTarget={step.call.name}
      alwaysScope={step.alwaysScope}
      risk={renderer.risk}
      riskText={renderer.riskText}
      ><ToolTrigger><ToolIcon /><ToolTitle /><ToolMeta /></ToolTrigger><ToolContent
        >{#if renderer.diff}<Diff files={diffFiles(renderer.diff as DiffToolMap, step)} />{:else}<ToolInput
          />{/if}{#if renderer.output && step.call.output !== undefined}<ToolOutput>{@render renderer.output(given)}</ToolOutput>{:else if !renderer.diff}<ToolOutput
          />{/if}<ToolError /></ToolContent
      ><ToolApproval /></Tool
    >{:else}<Tool
      call={step.call}
      error={step.error}
      onApprove={approve}
      onDeny={deny}
      onAlwaysAllow={step.alwaysScope ? always : undefined}
      alwaysTarget={step.call.name}
      alwaysScope={step.alwaysScope}
      risk={renderer?.risk}
      riskText={renderer?.riskText}
    />{/if}{/if}
