<!-- Its author's name, its text as Markdown, and Edit and Delete when it allows them, unless you pass children. -->
<script lang="ts">
  import type { ReviewCommentView } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { Markdown } from "../markdown/index.js";
  import { parts } from "./parts.js";
  import ReviewThreadCommentDelete from "./ReviewThreadCommentDelete.svelte";
  import ReviewThreadCommentEdit from "./ReviewThreadCommentEdit.svelte";

  let { children, ...props }: ComponentProps<typeof parts.Comment> = $props();
</script>

{#snippet fallback({ author, body, canEdit, canDelete, error }: ReviewCommentView)}{#if author}<span
      data-review-thread-author="">{author}</span
    >{/if}<Markdown data-review-thread-body="" source={body} />{#if canEdit || canDelete}<div
      data-review-thread-comment-actions=""><ReviewThreadCommentEdit /><ReviewThreadCommentDelete /></div
    >{/if}{#if error}<span data-review-thread-error="">{error}</span>{/if}{/snippet}

<parts.Comment {...props} children={children ?? fallback} />
