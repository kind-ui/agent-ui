<script module lang="ts">
  export const variants = [
    "stream",
    "extensions",
    "answer",
    "unsafe",
    "table",
    "details",
    "components",
    "highlight",
    "code-stream",
    "shiki",
  ];
</script>

<script lang="ts">
  import { flushSync } from "svelte";
  import { CodeBlock } from "../../../../src/svelte/code-block/index.js";
  import { Markdown } from "../../../../src/svelte/markdown/index.js";
  import { expose } from "../../shared/expose.js";
  import {
    answer,
    deferredHighlight,
    details,
    extensions,
    longAnswer,
    mathAndDiagrams,
    recordedEngine,
    references,
    shikiHighlight,
    unsafe,
    wideTable,
  } from "../../shared/markdown.js";

  import HostCode from "./markdown/HostCode.svelte";
  import HostImage from "./markdown/HostImage.svelte";
  import HostInlineCode from "./markdown/HostInlineCode.svelte";
  import HostLink from "./markdown/HostLink.svelte";
  import { renders } from "./markdown/renders.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  const frame = "m-4 w-[36rem] text-[var(--kind-color-fg)]";
  // svelte-ignore state_referenced_locally
  const added = variant === "extensions" ? extensions : undefined;
  const { engine, records } = recordedEngine(added);
  const { highlight, requests } = deferredHighlight();
  // svelte-ignore state_referenced_locally
  let source = $state(variant === "components" ? references : "");
  // svelte-ignore state_referenced_locally
  let streaming = $state(variant !== "components");
  let code = $derived(variant === "highlight" ? "const a = 1;" : "");

  expose({
    kindMarkdown: {
      source: added ? mathAndDiagrams : longAnswer,
      records,
      renders,
      append: (chunk: string) =>
        flushSync(() => {
          source += chunk;
          streaming = true;
        }),
      finish: () => flushSync(() => (streaming = false)),
    },
    kindCode: {
      requests,
      setCode: (next: string) => flushSync(() => (code = next)),
      append: (chunk: string) => flushSync(() => (code += chunk)),
    },
  });
</script>

{#if variant === "stream" || variant === "extensions"}
  <Markdown class={frame} {source} {streaming} {engine} extensions={added} />
{:else if variant === "answer"}
  <Markdown class={frame} source={answer} />
{:else if variant === "unsafe"}
  <Markdown class={frame} source={unsafe} />
{:else if variant === "table"}
  <Markdown class="m-4 w-80" source={wideTable} />
{:else if variant === "details"}
  <Markdown class={frame} source={details} />
{:else if variant === "components"}
  <Markdown
    class={frame}
    {source}
    {streaming}
    components={{ link: HostLink, image: HostImage, inlineCode: HostInlineCode, code: HostCode }}
  />
{:else if variant === "highlight"}
  <CodeBlock aria-label="Code" class={frame} {code} language="ts" {highlight} />
{:else}
  <CodeBlock
    aria-label="Code"
    class={frame}
    {code}
    language="ts"
    highlight={variant === "shiki" ? shikiHighlight : undefined}
    streaming
    lineNumbers
  />
{/if}
