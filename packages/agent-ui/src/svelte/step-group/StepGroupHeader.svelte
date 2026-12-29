<!--
  A disclosure for work rows rendered elsewhere by the host. Pass a `children` snippet, a `StepGroupHeaderTrigger`
  holding the parts, your own icon or a trailing time among them, to arrange it yourself.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { header } from "./parts.js";
  import StepGroupHeaderMeta from "./StepGroupHeaderMeta.svelte";
  import StepGroupHeaderTitle from "./StepGroupHeaderTitle.svelte";

  let { open = $bindable(), children, ...props }: ComponentProps<typeof header.Root> = $props();
</script>

{#snippet trigger()}<header.Trigger><header.Icon /><StepGroupHeaderTitle /><StepGroupHeaderMeta /></header.Trigger
  >{/snippet}

<header.Root {...props} bind:open children={children ?? trigger} />
