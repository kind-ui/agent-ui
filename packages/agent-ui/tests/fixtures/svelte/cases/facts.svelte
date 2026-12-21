<script module lang="ts">
  export const variants = ["all", "two"];
</script>

<script lang="ts">
  import { Facts } from "../../../../src/svelte/facts/index.js";
  import { expose } from "../../shared/expose.js";
  import { facts as initial, nextFacts } from "../../shared/facts.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  let facts = $state.raw(initial);
  const columns = $derived(variant === "two" ? 2 : undefined);

  expose({
    kindHost: {
      add: () => (facts = nextFacts.add(facts)),
      edit: () => (facts = nextFacts.edit(facts)),
    },
  });
</script>

<div class="w-full max-w-[40rem] p-6"><Facts id="facts" items={facts} {columns} /></div>
