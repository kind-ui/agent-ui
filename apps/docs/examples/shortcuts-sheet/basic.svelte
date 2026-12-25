<script lang="ts">
  import { ShortcutsSheet } from "@/components/ui/svelte/shortcuts-sheet/index.js";

  const items = [
    { keys: "enter", description: "Send", group: "composer" },
    { keys: "shift+enter", description: "New line", group: "composer" },
    { keys: "alt+up", description: "Edit the last queued message", group: "composer" },
  ];
</script>

<ShortcutsSheet shortcut="?" {items} groupLabels={{ composer: "Composer" }} />
