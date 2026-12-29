<script lang="ts">
  import { ReviewThread } from "../components/ui/svelte/review-thread/index.js";
</script>

<ReviewThread thread={{ id: "t1", title: "Plan", comments: [{ id: "c1", body: "Looks good." }] }} />
