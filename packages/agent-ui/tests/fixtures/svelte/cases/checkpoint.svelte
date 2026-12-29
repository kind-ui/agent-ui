<script module lang="ts">
  import type { AgentAction } from "@ui-sdk/svelte/agent";
  import { checkpointHost, RESTORE_CHOICES, SCOPED } from "../../shared/checkpoint.js";

  export const variants = ["all", "reduced", "scoped", "choices"];

  const { host, restore, compare } = checkpointHost();

  export const allow = (step: AgentAction) => !step.confirm || host.permit;
</script>

<script lang="ts">
  import { Checkpoint } from "../../../../src/svelte/checkpoint/index.js";
  import { expose } from "../../shared/expose.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  let restored = $state(false);
  let restoring = $state(false);
  let choice = $state("");

  const restoreChoice = (id: string) => {
    choice = id;
    restoring = true;
  };

  expose({ kindHost: host, kindCheckpoint: { restore: (next: boolean) => (restored = next) } });
</script>

<div class="flex w-[28rem] flex-col gap-4 p-6">
{#if variant === "choices"}
  <Checkpoint id="checkpoint" restoreChoices={RESTORE_CHOICES} {restoring} {restored} onRestore={restoreChoice} />
  <p data-choice>{choice}</p>
  <button type="button" data-finish onclick={() => (restored = true)}>Finish restore</button>
{:else}
  <p id="above">Above</p
  ><Checkpoint
    id="checkpoint"
    description="Before editing auth.ts"
    onRestore={restore}
    {restored}
    motion={variant === "reduced" ? "reduced" : undefined}
    {...(variant === "scoped" ? { ...SCOPED, onCompare: compare } : {})}
  /><p id="below">Below</p>
{/if}
</div>
