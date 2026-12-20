<script module lang="ts">
  export const variants = ["html", "url", "same-origin", "scheme"];
</script>

<script lang="ts">
  import { PreviewFrame } from "../../../../src/svelte/preview-frame/index.js";
  import { PREVIEW_HTML } from "../../shared/sandbox-frames.js";

  let { variant, params }: { variant: string; params: URLSearchParams } = $props();

  const sources: Record<string, string | undefined> = $derived({
    html: undefined,
    url: params.get("src") ?? "",
    "same-origin": "/",
    scheme: "javascript:alert(1)",
  });
</script>

<PreviewFrame
  id="preview"
  label={variant === "html" ? "Landing page" : undefined}
  html={variant === "html" ? PREVIEW_HTML : undefined}
  src={sources[variant]}
  class="m-4 w-[56rem] max-w-[calc(100vw-2rem)]"
/>
