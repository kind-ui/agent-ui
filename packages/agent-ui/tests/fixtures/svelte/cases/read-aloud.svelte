<script module lang="ts">
  export const variants = ["all", "no-speech"];
</script>

<script lang="ts">
  import { ReadAloud } from "../../../../src/svelte/read-aloud/index.js";
  import { fakeSpeech, readAloudText } from "../../shared/shell-keys.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();
  const speech = $derived(variant === "no-speech" ? undefined : fakeSpeech());
</script>

<div class="p-6">
  <ReadAloud id="reader" {speech} text={readAloudText} />
</div>
