<script lang="ts">
  import { ChangeReview } from "../components/ui/svelte/change-review/index.js";
</script>

<ChangeReview files={[{ path: "src/app.ts", before: "const a = 1;\n", after: "const a = 2;\n" }]} />
