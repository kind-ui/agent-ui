<!-- The panel, a `section` named by the sidebar's `label`, a `complementary` landmark: a Resizable panel beside the page, else a modal drawer. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { KindResizablePanel } from "../internal/resizable/index.js";
  import { parts } from "./parts.js";

  type PanelProps = ComponentProps<typeof parts.Heading>;
  type Handed = Parameters<NonNullable<PanelProps["render"]>>[0];

  let { render: own, ...props }: PanelProps = $props();
</script>

<parts.Heading {...props}>
  {#snippet render(handed: Handed)}
    <KindResizablePanel {...handed.state.resizablePanel}>
      {#if own}{@render own(handed)}{:else}<section {...handed.props}>{@render handed.children?.(handed.state)}</section>{/if}
    </KindResizablePanel>
  {/snippet}
</parts.Heading>
