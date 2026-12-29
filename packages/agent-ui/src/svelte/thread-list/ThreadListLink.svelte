<!--
  A thread's link: its title and its one mark, then its second line, unless you pass children. With `hoverPreview`, it
  opens the row's `ThreadListPreviewCard`.
-->
<script lang="ts">
  import type { ThreadListLinkState, ThreadListSummaryState } from "@kind-ui/agent-ui/core";
  import { HoverCardTrigger } from "@ui-sdk/svelte/hover-card";
  import type { ComponentProps } from "svelte";
  import { parts, previewController } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Link> = $props();

  const preview = previewController();
  const joined = $derived(!!preview?.());
</script>

{#snippet fallback({ value, title, icon, meta }: ThreadListLinkState)}{#if icon}<img
    data-thread-list-leading=""
    src={icon}
    alt=""
  />{/if}<span data-thread-list-title="">{title}</span>{#each meta ?? [] as label}<span
    data-thread-list-meta="">{label}</span
  >{/each}<parts.Status
    {value}
  /><parts.Unread {value} /><parts.Summary {value} children={summary} />{/snippet}

{#snippet summary({ lead, pieces }: ThreadListSummaryState)}{lead}{#if lead && pieces.length > 0}{" · "}{/if}{#each pieces as piece, index (index)}{#if index % 2}<code
        >{piece}</code
      >{:else}{piece}{/if}{/each}{/snippet}

{#if joined}<HoverCardTrigger payload={props.value}>
    {#snippet render({ props: trigger }: { props: Record<string, unknown> })}<parts.Link
        {...props}
        {...trigger}
        children={children ?? fallback}
      />{/snippet}
  </HoverCardTrigger>{:else}<parts.Link {...props} children={children ?? fallback} />{/if}
