<!-- The text box, its error, Cancel and Comment, unless you pass children. Mod+Enter sends, Escape closes. -->
<script lang="ts" module>
  // Loaded with the first default composer, so a Diff without comments carries none of it.
  let textarea: Promise<typeof import("../internal/textarea/index.js")> | undefined;
  const loadTextarea = () => (textarea ??= import("../internal/textarea/index.js"));
</script>

<script lang="ts">
  import type { DiffComposerInputState, DiffComposerView } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import DiffComposerCancel from "./DiffComposerCancel.svelte";
  import DiffComposerSubmit from "./DiffComposerSubmit.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.ComposerCell> = $props();
</script>

{#snippet fallback({ composer, input }: { composer: DiffComposerView | null; input: DiffComposerInputState | undefined })}{#if input}{#await loadTextarea()}<span
      data-diff-composer-fallback=""
    ></span>{:then { KindTextarea }}<KindTextarea
      controller={input.controller}
      defaultValue={input.defaultValue}
      readOnly={input.readOnly}
      aria-label={input.label}
      placeholder={input.placeholder}
      rows={3}
    />{/await}{/if}{#if composer?.error}<span data-diff-error="">{composer.error}</span>{/if}<span
    data-diff-composer-actions=""><DiffComposerCancel /><DiffComposerSubmit /></span
  >{/snippet}

<parts.ComposerCell {...props} children={children ?? fallback} />
