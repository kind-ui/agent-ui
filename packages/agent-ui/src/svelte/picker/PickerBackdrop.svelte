<!-- Dims the page beneath the list while `popup` is `"dialog"`. A press on it closes the list. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { type PickerParts, pickerConfig } from "./parts.js";

  let props: ComponentProps<PickerParts["Backdrop"]> = $props();
  const { parts } = pickerConfig();
</script>

<parts.Backdrop {...props} />
