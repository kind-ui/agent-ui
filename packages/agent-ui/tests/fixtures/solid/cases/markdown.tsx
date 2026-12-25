import type { Highlight, MarkdownExtension } from "@kind-ui/agent-ui/core";
import { createMemo, createSignal, flush, omit, onSettled, Show } from "solid-js";
import { CodeBlock } from "../../../../src/solid/code-block.js";
import {
  Markdown,
  type MarkdownCodeProps,
  type MarkdownImageProps,
  type MarkdownInlineCodeProps,
  type MarkdownLinkProps,
} from "../../../../src/solid/markdown.js";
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

const frame = "m-4 w-[36rem] text-[var(--kind-color-fg)]";

function Stream(props: { text?: string; added?: MarkdownExtension[] }) {
  const { engine, records } = recordedEngine(props.added);
  const [source, setSource] = createSignal("");
  const [streaming, setStreaming] = createSignal(true);
  onSettled(() =>
    expose({
      kindMarkdown: {
        source: props.text ?? longAnswer,
        records,
        append: (chunk: string) => {
          setSource((current) => current + chunk);
          flush();
        },
        finish: () => {
          setStreaming(false);
          flush();
        },
      },
    }),
  );
  return (
    <Markdown
      class={frame}
      source={source()}
      streaming={streaming()}
      engine={engine}
      extensions={props.added}
    />
  );
}

const renders: string[] = [];

function HostLink(props: MarkdownLinkProps) {
  const to = createMemo(() => {
    renders.push(props.source);
    return resolveReference(props.source) ?? props.href;
  });
  return (
    <Show when={to()} fallback={<s>{props.children}</s>}>
      <a href={to()} title={props.title} data-text={props.text}>
        {props.children}
      </a>
    </Show>
  );
}

function HostImage(props: MarkdownImageProps) {
  const alt = createMemo(() => {
    renders.push(props.alt);
    return props.alt;
  });
  const image = () => <img src={props.src} alt={alt()} title={props.title} />;
  return (
    <Show when={props.linked} fallback={<button type="button">{image()}</button>}>
      {image()}
    </Show>
  );
}

function HostInlineCode(props: MarkdownInlineCodeProps) {
  const to = () => (props.linked ? undefined : resolveReference(props.code));
  return (
    <Show when={to()} fallback={<code>{props.code}</code>}>
      <a href={to()}>
        <code>{props.code}</code>
      </a>
    </Show>
  );
}

function HostCode(props: MarkdownCodeProps) {
  return (
    <figure>
      <figcaption>{props.meta}</figcaption>
      <CodeBlock aria-label="Code" {...omit(props, "meta")} />
    </figure>
  );
}

function References() {
  const [source, setSource] = createSignal(references);
  const [streaming, setStreaming] = createSignal(false);
  onSettled(() =>
    expose({
      kindMarkdown: {
        renders,
        append: (chunk: string) => {
          setSource((current) => current + chunk);
          setStreaming(true);
          flush();
        },
      },
    }),
  );
  return (
    <Markdown
      class={frame}
      source={source()}
      streaming={streaming()}
      components={{ link: HostLink, image: HostImage, inlineCode: HostInlineCode, code: HostCode }}
    />
  );
}

function Highlighted() {
  const { highlight, requests } = deferredHighlight();
  const [code, setCode] = createSignal("const a = 1;");
  onSettled(() =>
    expose({
      kindCode: {
        requests,
        setCode: (next: string) => {
          setCode(next);
          flush();
        },
      },
    }),
  );
  return <CodeBlock aria-label="Code" class={frame} code={code()} language="ts" highlight={highlight} />;
}

function Streaming(props: { highlight?: Highlight }) {
  const [code, setCode] = createSignal("");
  onSettled(() =>
    expose({
      kindCode: {
        append: (chunk: string) => {
          setCode((current) => current + chunk);
          flush();
        },
      },
    }),
  );
  return (
    <CodeBlock
      aria-label="Code"
      class={frame}
      code={code()}
      language="ts"
      highlight={props.highlight}
      streaming
      lineNumbers
    />
  );
}

export const cases = {
  stream: () => <Stream />,
  extensions: () => <Stream text={mathAndDiagrams} added={extensions} />,
  answer: () => <Markdown class={frame} source={answer} />,
  unsafe: () => <Markdown class={frame} source={unsafe} />,
  table: () => <Markdown class="m-4 w-80" source={wideTable} />,
  details: () => <Markdown class={frame} source={details} />,
  components: () => <References />,
  highlight: () => <Highlighted />,
  "code-stream": () => <Streaming />,
  shiki: () => <Streaming highlight={shikiHighlight} />,
};
