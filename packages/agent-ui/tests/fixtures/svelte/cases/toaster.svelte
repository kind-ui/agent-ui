<script module lang="ts">
  export const variants = ["all", "stack", "reduced"] as const;
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import { createToaster, Toaster } from "../../../../src/svelte/toaster/index.js";
  import { TOASTS, toasterHost } from "../../shared/toaster.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  const queue = createToaster();
  const { show, stack } = toasterHost(queue);

  onMount(() => {
    if (variant === "stack") stack();
  });
</script>

<div class="flex gap-2 p-6">
  {#each TOASTS as [name, label] (name)}<button id={name} type="button" onclick={show[name]}>{label}</button>{/each}
  <Toaster toaster={queue} motion={variant === "reduced" ? "reduced" : "auto"} />
</div>
