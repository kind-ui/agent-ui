<!-- The box a reply or an edit is written in, its error, Cancel and Reply, unless you pass children. -->
<script lang="ts">
  import type { ReviewThreadComposerView, ReviewThreadInputState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { KindTextarea } from "../internal/textarea/index.js";
  import { parts } from "./parts.js";
  import ReviewThreadComposerCancel from "./ReviewThreadComposerCancel.svelte";
  import ReviewThreadComposerSubmit from "./ReviewThreadComposerSubmit.svelte";

  let { children, ...props }: ComponentProps<typeof parts.Composer> = $props();
</script>

{#snippet fallback({
  composer,
  input,
}: {
  composer: ReviewThreadComposerView | null;
  input: ReviewThreadInputState | undefined;
})}{#if input}<KindTextarea
      controller={input.controller}
      defaultValue={input.defaultValue}
      readOnly={input.readOnly}
      aria-label={input.label}
      placeholder={input.placeholder}
      rows={3}
    />{/if}{#if composer?.error}<span data-review-thread-error="">{composer.error}</span>{/if}<span
    data-review-thread-composer-actions=""><ReviewThreadComposerCancel /><ReviewThreadComposerSubmit /></span
  >{/snippet}

<parts.Composer {...props} children={children ?? fallback} />
