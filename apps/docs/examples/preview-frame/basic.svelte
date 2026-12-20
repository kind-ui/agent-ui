<script lang="ts">
  import { PreviewFrame } from "@/components/ui/svelte/preview-frame/index.js";
  import { page } from "./page";
</script>

<PreviewFrame label="Release notes" html={page} class="w-full" />
