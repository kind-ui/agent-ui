<!-- Its author's name and its text, unless you pass children. -->
<script lang="ts">
  import type { DiffCommentView } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  const loadMarkdown = () => import("../markdown/index.js");
  let { children, ...props }: ComponentProps<typeof parts.Comment> = $props();
</script>

{#snippet label({ text }: { text: string })}{text}{/snippet}

{#snippet fallback({ author, body, canEdit, canDelete, error }: DiffCommentView)}{#if author}<span
      data-diff-comment-author="">{author}</span
    >{/if}<div data-diff-comment-body="">{#await loadMarkdown()}{body}{:then { Markdown }}<Markdown source={body} />{/await}</div>{#if canEdit || canDelete}<div data-diff-comment-actions=""><parts.CommentEdit children={label} /><parts.CommentDelete children={label} /></div>{/if}{#if error}<span data-diff-error="">{error}</span>{/if}{/snippet}

<parts.Comment {...props} children={children ?? fallback} />
