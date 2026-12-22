<!-- The fact at index `value`. Without children, it shows its label, value and hint. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import FactsHint from "./FactsHint.svelte";
  import FactsLabel from "./FactsLabel.svelte";
  import FactsValue from "./FactsValue.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Item> = $props();
</script>

{#snippet fallback()}<FactsLabel /><FactsValue /><FactsHint />{/snippet}

<parts.Item {...props} children={children ?? fallback} />
