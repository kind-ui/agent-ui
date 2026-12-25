<script lang="ts">
  import { Terminal } from "@/components/ui/svelte/terminal/index.js";

  const output = Array.from({ length: 40 }, (_, index) => `✓ Task ${index + 1} finished`).join("\n");
</script>

<Terminal command="npm run verify" {output} exitCode={0} defaultOpen resizable class="w-full" />
