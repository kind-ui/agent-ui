<script setup lang="ts">
import { type FunctionalComponent, h } from "vue";
import { Markdown, type MarkdownInlineCodeProps, type MarkdownLinkProps } from "@/components/ui/vue/markdown";

const source =
  "The redirect loses its query in [auth.ts, line 42](src/auth.ts:42), called from `src/session.ts`.";

function fileUrl(path: string) {
  const [, file, line] = /^(src\/[\w./-]+?)(?::(\d+))?$/.exec(path) ?? [];
  return file && `https://github.com/acme/app/blob/main/${file}${line ? `#L${line}` : ""}`;
}

const Link: FunctionalComponent<MarkdownLinkProps> = ({ href, source }, { slots }) =>
  h("a", { href: fileUrl(source) ?? href }, slots.default?.());
Link.props = ["href", "source", "title", "text"];

const InlineCode: FunctionalComponent<MarkdownInlineCodeProps> = ({ code, linked }) => {
  const url = linked ? undefined : fileUrl(code);
  return url ? h("a", { href: url }, h("code", code)) : h("code", code);
};
InlineCode.props = ["code", "linked"];

const components = { link: Link, inlineCode: InlineCode };
</script>

<template>
  <Markdown :source="source" :components="components" />
</template>
