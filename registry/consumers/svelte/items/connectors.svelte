<script lang="ts">
  import { Connectors } from "../components/ui/svelte/connectors/index.js";
</script>

<Connectors connectors={[{ id: "github", name: "GitHub", status: "connected", tools: [{ id: "search", name: "Search", enabled: true }] }]} />
