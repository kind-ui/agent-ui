<!-- The `editNote`, before Cancel and Save, shown while it's set. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let props: ComponentProps<typeof parts.EditNote> & { children?: never } = $props();
</script>

<parts.EditNote {...props}>
  {#snippet children({ text })}{text}{/snippet}
</parts.EditNote>
