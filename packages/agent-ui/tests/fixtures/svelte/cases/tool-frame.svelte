<script module lang="ts">
  export const variants = ["basic", "invalid", "proxy"];
</script>

<script lang="ts">
  import { ToolFrame } from "../../../../src/svelte/tool-frame/index.js";
  import { expose } from "../../shared/expose.js";
  import { forecastCall, frameHost, invalidResource, viewResource } from "../../shared/sandbox-frames.js";

  let { variant, params }: { variant: string; params: URLSearchParams } = $props();

  const { host, onToolCall, onMessage } = frameHost();
  expose({ kindHost: host });
  const basic = $derived(variant === "basic");
</script>

<ToolFrame
  id="frame"
  label="Weather"
  resource={variant === "invalid" ? invalidResource : viewResource}
  call={basic ? forecastCall : undefined}
  theme={basic ? "dark" : undefined}
  proxy={variant === "proxy" ? (params.get("proxy") ?? "") : undefined}
  onToolCall={basic ? onToolCall : undefined}
  onMessage={basic ? onMessage : undefined}
  class="m-4 w-[36rem] max-w-[calc(100vw-2rem)]"
/>
