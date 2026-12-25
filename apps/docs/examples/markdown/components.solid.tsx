import { Show } from "solid-js";
import {
  Markdown,
  type MarkdownInlineCodeProps,
  type MarkdownLinkProps,
} from "@/components/ui/solid/markdown";

const source =
  "The redirect loses its query in [auth.ts, line 42](src/auth.ts:42), called from `src/session.ts`.";

function fileUrl(path: string) {
  const [, file, line] = /^(src\/[\w./-]+?)(?::(\d+))?$/.exec(path) ?? [];
  return file && `https://github.com/acme/app/blob/main/${file}${line ? `#L${line}` : ""}`;
}

function Link(props: MarkdownLinkProps) {
  return <a href={fileUrl(props.source) ?? props.href}>{props.children}</a>;
}

function InlineCode(props: MarkdownInlineCodeProps) {
  const url = () => (props.linked ? undefined : fileUrl(props.code));
  return (
    <Show when={url()} fallback={<code>{props.code}</code>}>
      <a href={url()}>
        <code>{props.code}</code>
      </a>
    </Show>
  );
}

const components = { link: Link, inlineCode: InlineCode };

export default function MarkdownComponentsExample() {
  return <Markdown source={source} components={components} />;
}
