<script lang="ts">
import type { FollowController } from "@kind-ui/agent-ui/core";
import type { ComponentProps } from "svelte";
import { FollowJump, parts } from "./parts.js";

let { controller, render, ...props }: ComponentProps<typeof parts.Jump> & { controller?: FollowController } =
  $props();
</script>

{#snippet label({ label }: { label: string })}{label}{/snippet}

{#snippet renderFollow({ props, state }: Parameters<NonNullable<ComponentProps<typeof FollowJump>["render"]>>[0])}
  {#snippet children()}{@render label(state)}{/snippet}
  {@render render?.({ props, state, children })}
{/snippet}

{#if controller}<FollowJump {...props} followController={controller} children={label} render={render ? renderFollow : undefined} />{:else}<parts.Jump {...props} {render} />{/if}
