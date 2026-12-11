<script lang="ts">
  import { ApprovalMode } from "@/components/ui/svelte/approval-mode/index.js";

  let value = $state("ask");
</script>

<ApprovalMode bind:value learnMoreHref="#agent" />
