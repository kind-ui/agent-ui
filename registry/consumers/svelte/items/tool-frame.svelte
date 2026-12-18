<script lang="ts">
  import { ToolFrame } from "../components/ui/svelte/tool-frame/index.js";
</script>

<ToolFrame
  label="Weather"
  resource={{ uri: "ui://weather/forecast", mimeType: "text/html;profile=mcp-app", text: "<p>21°C</p>" }}
/>
