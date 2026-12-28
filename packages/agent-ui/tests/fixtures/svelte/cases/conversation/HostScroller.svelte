<script lang="ts">
  import { ConversationJump, FollowMinimap } from "../../../../../src/svelte/conversation/index.js";
  import { fixtureFollow, hostTurns } from "../../../shared/conversation.js";

  let viewport: HTMLDivElement | undefined = $state();
  const follow = fixtureFollow(() => viewport);
  $effect(() => {
    if (viewport) return follow.connect(viewport);
  });
</script>

<div bind:this={viewport} data-host-scroller class="h-32 overflow-auto">
  {#each Array.from({ length: 10 }, (_, index) => index + 1) as number (number)}
    <p class="h-6">Message {number}</p>
  {/each}
</div>
<ConversationJump controller={follow} />
<FollowMinimap class="h-32" followController={follow} turns={hostTurns} />
