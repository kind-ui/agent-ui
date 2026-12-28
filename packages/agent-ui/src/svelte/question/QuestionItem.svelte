<!--
  The question whose `id` is `value`. Without children, it shows its prompt, its description, its choices, text box or
  field, and why its answer doesn't fit.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import QuestionChoices from "./QuestionChoices.svelte";
  import QuestionField from "./QuestionField.svelte";
  import QuestionItemDescription from "./QuestionItemDescription.svelte";
  import QuestionItemError from "./QuestionItemError.svelte";
  import QuestionPreview from "./QuestionPreview.svelte";
  import QuestionPrompt from "./QuestionPrompt.svelte";
  import QuestionText from "./QuestionText.svelte";

  let { children, ...props }: ComponentProps<typeof parts.Item> = $props();
</script>

{#snippet defaultParts()}
  <QuestionPrompt
  /><QuestionItemDescription
  /><QuestionChoices
  /><QuestionPreview
  /><QuestionText
  /><QuestionField
  /><QuestionItemError />
{/snippet}

<parts.Item {...props} children={children ?? defaultParts} />
