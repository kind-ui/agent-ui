<script lang="ts">
  import { ToolFrame } from "@/components/ui/svelte/tool-frame/index.js";
  import { call, callTool, resource } from "./view";
</script>

<ToolFrame label="Forecast" {resource} {call} onToolCall={callTool} class="w-full" />
