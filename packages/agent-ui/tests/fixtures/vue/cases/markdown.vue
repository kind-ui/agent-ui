<script lang="ts">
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
] as const;
</script>

<script setup lang="ts">
import { type FunctionalComponent, h, onMounted, shallowRef } from "vue";
import { CodeBlock } from "../../../../src/vue/code-block.js";
import {
  Markdown,
  type MarkdownCodeProps,
  type MarkdownImageProps,
  type MarkdownInlineCodeProps,
  type MarkdownLinkProps,
} from "../../../../src/vue/markdown.js";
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
  resolveReference,
  shikiHighlight,
  unsafe,
  wideTable,
} from "../../shared/markdown.js";
import { useFlush } from "./flush.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const frame = "m-4 w-[36rem] text-[var(--kind-color-fg)]";
const flush = useFlush();

const added = props.variant === "extensions" ? extensions : undefined;
const { engine, records } = recordedEngine(added);
const source = shallowRef(props.variant === "components" ? references : "");
const streaming = shallowRef(props.variant !== "components");
const { highlight, requests } = deferredHighlight();
const code = shallowRef(props.variant === "highlight" ? "const a = 1;" : "");

const renders: string[] = [];

const HostLink: FunctionalComponent<MarkdownLinkProps> = ({ href, source, title, text }, { slots }) => {
  renders.push(source);
  const to = resolveReference(source) ?? href;
  return to ? h("a", { href: to, title, "data-text": text }, slots.default?.()) : h("s", slots.default?.());
};
HostLink.props = ["href", "source", "title", "text"];

const HostImage: FunctionalComponent<MarkdownImageProps> = ({ src, alt, title, linked }) => {
  renders.push(alt);
  const image = h("img", { src, alt, title });
  return linked ? image : h("button", { type: "button" }, image);
};
HostImage.props = ["src", "source", "alt", "title", "linked"];

const HostInlineCode: FunctionalComponent<MarkdownInlineCodeProps> = ({ code, linked }) => {
  const to = linked ? undefined : resolveReference(code);
  return to ? h("a", { href: to }, h("code", code)) : h("code", code);
};
HostInlineCode.props = ["code", "linked"];

const HostCode: FunctionalComponent<MarkdownCodeProps> = ({ meta, ...code }) =>
  h("figure", [h("figcaption", meta), h(CodeBlock, { "aria-label": "Code", ...code })]);
HostCode.props = ["code", "language", "meta", "highlight", "streaming", "diagram"];

onMounted(() => {
  if (props.variant === "components")
    expose({
      kindMarkdown: {
        renders,
        append: (chunk: string) =>
          flush(() => {
            source.value += chunk;
            streaming.value = true;
          }),
      },
    });
  if (props.variant === "stream" || props.variant === "extensions")
    expose({
      kindMarkdown: {
        source: added ? mathAndDiagrams : longAnswer,
        records,
        append: (chunk: string) => flush(() => (source.value += chunk)),
        finish: () => flush(() => (streaming.value = false)),
      },
    });
  if (props.variant === "highlight")
    expose({ kindCode: { requests, setCode: (next: string) => flush(() => (code.value = next)) } });
  if (props.variant === "code-stream" || props.variant === "shiki")
    expose({ kindCode: { append: (chunk: string) => flush(() => (code.value += chunk)) } });
});
</script>

<template>
  <Markdown
    v-if="variant === 'stream' || variant === 'extensions'"
    :class="frame"
    :source="source"
    :streaming="streaming"
    :engine="engine"
    :extensions="added"
  />
  <Markdown v-else-if="variant === 'answer'" :class="frame" :source="answer" />
  <Markdown v-else-if="variant === 'unsafe'" :class="frame" :source="unsafe" />
  <Markdown v-else-if="variant === 'table'" class="m-4 w-80" :source="wideTable" />
  <Markdown v-else-if="variant === 'details'" :class="frame" :source="details" />
  <Markdown
    v-else-if="variant === 'components'"
    :class="frame"
    :source="source"
    :streaming="streaming"
    :components="{ link: HostLink, image: HostImage, inlineCode: HostInlineCode, code: HostCode }"
  />
  <CodeBlock
    v-else-if="variant === 'highlight'"
    aria-label="Code"
    :class="frame"
    :code="code"
    language="ts"
    :highlight="highlight"
  />
  <CodeBlock
    v-else
    aria-label="Code"
    :class="frame"
    :code="code"
    language="ts"
    :highlight="variant === 'shiki' ? shikiHighlight : undefined"
    streaming
    line-numbers
  />
</template>
