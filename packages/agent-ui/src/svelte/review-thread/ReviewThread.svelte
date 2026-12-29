<!--
  A review comment thread on its own: its title, its comments, Reply and Resolve, and the box a reply or an edit is
  written in. The same thread Diff draws under a line. To arrange the parts yourself, pass children or use
  `ReviewThreadRoot`.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import ReviewThreadActions from "./ReviewThreadActions.svelte";
  import ReviewThreadComments from "./ReviewThreadComments.svelte";
  import ReviewThreadComposer from "./ReviewThreadComposer.svelte";
  import ReviewThreadError from "./ReviewThreadError.svelte";
  import ReviewThreadToggle from "./ReviewThreadToggle.svelte";

  let { children, ...props }: ComponentProps<typeof parts.Root> = $props();
</script>

{#snippet fallback()}<ReviewThreadToggle /><ReviewThreadComments /><ReviewThreadError /><ReviewThreadComposer
  /><ReviewThreadActions />{/snippet}

<parts.Root {...props} children={children ?? fallback} />
