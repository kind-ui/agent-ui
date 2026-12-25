<!-- Hands the grid's preview card to the links inside it. -->
<script lang="ts">
  import type { ThreadListGridState } from "@kind-ui/agent-ui/core";
  import type { Snippet } from "svelte";
  import { setPreview } from "./parts.js";

  let { preview, children }: { preview: ThreadListGridState["preview"]; children: Snippet } = $props();

  setPreview(() => preview);
</script>

{@render children()}
