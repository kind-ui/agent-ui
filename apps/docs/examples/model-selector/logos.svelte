<!-- The model marks Agent UI ships, from svg-logos (CC0). Gemini's names its gradients, filters and masks, so it goes
in as an image, whose ids stay its own. -->
<script module lang="ts">
  import { MODEL_MARKS, type SvgIcon } from "@kind-ui/agent-ui/core";

  export { ClaudeLogo, GeminiLogo, GPTLogo, GrokLogo, MAILogo };

  const { claude, gpt, gemini, grok, mai } = MODEL_MARKS;
  const geminiUrl = `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${gemini.width} ${gemini.height}">${gemini.body}</svg>`,
  )}`;
</script>

{#snippet mark(icon: SvgIcon)}
  <svg viewBox="0 0 {icon.width} {icon.height}" fill="currentColor" aria-hidden="true">{@html icon.body}</svg>
{/snippet}

{#snippet ClaudeLogo()}{@render mark(claude)}{/snippet}
{#snippet GPTLogo()}{@render mark(gpt)}{/snippet}
{#snippet GeminiLogo()}<img src={geminiUrl} alt="" />{/snippet}
{#snippet GrokLogo()}{@render mark(grok)}{/snippet}
{#snippet MAILogo()}{@render mark(mai)}{/snippet}
