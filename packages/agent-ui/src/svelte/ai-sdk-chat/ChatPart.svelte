<script lang="ts">
  import type { ChatActions, ChatViewPart } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { rendererFor, toolDisplay, toolRendererProps } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
  import { Diff } from "../diff/index.js";
  import { Markdown } from "../markdown/index.js";
  import { Plan } from "../plan/index.js";
  import { Question } from "../question/index.js";
  import { Reasoning } from "../reasoning/index.js";
  import { Subagent } from "../subagent/index.js";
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
    ToolRetry,
    ToolTitle,
    ToolTrigger,
  } from "../tool/index.js";
  import ChatParts from "./ChatParts.svelte";
  import type { ChatMessagePartsProps } from "./view.js";

  let {
    part,
    actions,
    extensions,
    markdownComponents,
    tools,
    dynamic,
    data,
  }: { part: ChatViewPart; actions: ChatActions } & Pick<ChatMessagePartsProps, "extensions" | "markdownComponents" | "tools" | "dynamic" | "data"> =
    $props();

  const step = $derived(part.type === "step" && part.step.kind === "tool" ? part.step : undefined);
  const approval = $derived(step?.call.approval);
  const renderer = $derived(step && rendererFor({ tools, dynamic }, step.call));
  const shown = $derived(step && toolDisplay(renderer, step, actions));
  const given = $derived(step && toolRendererProps(step, actions));
  const retry = $derived(renderer?.retry);
  const onRetry = $derived(retry && given && (() => retry(given)));
  const dataRenderer = $derived(
    part.type === "data" && data && Object.hasOwn(data, part.name) ? data[part.name] : undefined,
  );
  const approve = (decision: { reason?: string }) => approval && actions.approve(approval, decision);
  const deny = (decision: { reason?: string }) => approval && actions.deny(approval, decision);
  const always = (decision: { reason?: string }) => approval && actions.alwaysAllow(approval, decision);
</script>

{#if part.type === "text"}<Markdown data-message-text="" source={part.text} streaming={part.state === "streaming"} {extensions} components={markdownComponents} />{:else if part.type === "reasoning"}<Reasoning
    status={part.state === "streaming" ? "running" : "complete"}
    text={part.text}
    {extensions}
    components={markdownComponents}
  />{:else if part.type === "data"}{#if dataRenderer}{@render dataRenderer({ id: part.id, data: part.data })}{/if}{:else if step && given && shown}{#if shown.kind === "render" && renderer?.render}{@render renderer.render(given)}{:else if shown.kind === "terminal"}<Terminal
      {...shown.terminal}
      {approval}
      onApprove={approve}
      onDeny={deny}
      onAlwaysAllow={step.alwaysScope ? always : undefined}
      alwaysTarget={step.call.name}
      alwaysScope={step.alwaysScope}
      risk={renderer?.risk}
      riskText={renderer?.riskText}
    />{:else if shown.kind === "plan"}<Plan items={shown.plan.items} label={shown.plan.label} />{:else if shown.kind === "subagent"}<Subagent
      label={shown.subagent.label}
      agentName={shown.subagent.agentName}
      status={shown.subagent.status}
      result={shown.subagent.result}
      >{#if shown.parts.length > 0}<ChatParts parts={shown.parts} {actions} {extensions} {markdownComponents} {tools} {dynamic} {data} />{/if}</Subagent
    >{:else if shown.kind === "question"}<Question
      questions={shown.question.questions}
      submitted={shown.question.submitted}
      onSubmit={shown.question.onSubmit}
      onSkip={shown.question.onSkip}
    />{:else if shown.kind === "row"}<Tool call={step.call} error={step.error}
      ><ToolTrigger><ToolIcon /><ToolTitle /><ToolMeta /></ToolTrigger
      >{#if shown.detail}<ToolContent><Markdown source={shown.detail} {extensions} components={markdownComponents} /></ToolContent>{/if}</Tool
    >{:else if shown.kind === "tool" && (shown.files || shown.output)}<Tool
      call={step.call}
      error={step.error}
      {onRetry}
      onApprove={approve}
      onDeny={deny}
      onAlwaysAllow={step.alwaysScope ? always : undefined}
      alwaysTarget={step.call.name}
      alwaysScope={step.alwaysScope}
      risk={renderer?.risk}
      riskText={renderer?.riskText}
      ><ToolTrigger><ToolIcon /><ToolTitle /><ToolMeta /></ToolTrigger><ToolContent
        >{#if shown.files}<Diff files={shown.files} />{:else}<ToolInput
          />{/if}{#if renderer?.output && step.call.output !== undefined}<ToolOutput>{@render renderer.output(given)}</ToolOutput>{:else if !shown.files}<ToolOutput
          />{/if}<ToolError /><ToolRetry /></ToolContent
      ><ToolApproval /></Tool
    >{:else}<Tool
      call={shown.kind === "tool" ? shown.call ?? step.call : step.call}
      error={step.error}
      {onRetry}
      onApprove={approve}
      onDeny={deny}
      onAlwaysAllow={step.alwaysScope ? always : undefined}
      alwaysTarget={step.call.name}
      alwaysScope={step.alwaysScope}
      risk={renderer?.risk}
      riskText={renderer?.riskText}
    />{/if}{/if}
