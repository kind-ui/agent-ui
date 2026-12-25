<script module lang="ts">
  export const variants = ["all", "empty"];
</script>

<script lang="ts">
  import { ShortcutsSheet } from "../../../../src/svelte/shortcuts-sheet/index.js";
  import { registerPageShortcut, sheetGroupLabels, sheetItems } from "../../shared/shell-keys.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();
  const empty = $derived(variant === "empty");

  $effect(() => (empty ? undefined : registerPageShortcut()));
</script>

<div class="p-6">
  <ShortcutsSheet
    id="sheet"
    shortcut={empty ? undefined : "?"}
    items={empty ? [] : sheetItems}
    groupLabels={sheetGroupLabels}
  />
</div>
