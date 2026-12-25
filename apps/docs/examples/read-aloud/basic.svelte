<script lang="ts">
  import { createSpeechSynthesis } from "@kind-ui/agent-ui/core";
  import { ReadAloud } from "@/components/ui/svelte/read-aloud/index.js";

  const speech = createSpeechSynthesis();
  const text =
    "Retries now wait a little longer each time, up to 30 seconds, so a flaky network no longer fails the export. Failed batches are kept and sent again on the next run.";
</script>

<ReadAloud {speech} {text} />
