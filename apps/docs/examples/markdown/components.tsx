"use client";

import { Markdown, type MarkdownInlineCodeProps, type MarkdownLinkProps } from "@/components/ui/markdown";

const source =
  "The redirect loses its query in [auth.ts, line 42](src/auth.ts:42), called from `src/session.ts`.";

function fileUrl(path: string) {
  const [, file, line] = /^(src\/[\w./-]+?)(?::(\d+))?$/.exec(path) ?? [];
  return file && `https://github.com/acme/app/blob/main/${file}${line ? `#L${line}` : ""}`;
}

function Link({ href, source, children }: MarkdownLinkProps) {
  return <a href={fileUrl(source) ?? href}>{children}</a>;
}

function InlineCode({ code, linked }: MarkdownInlineCodeProps) {
  const url = linked ? undefined : fileUrl(code);
  const text = <code>{code}</code>;
  return url ? <a href={url}>{text}</a> : text;
}

const components = { link: Link, inlineCode: InlineCode };

export default function MarkdownComponentsExample() {
  return <Markdown source={source} components={components} />;
}
