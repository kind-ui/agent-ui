import type { CodeBlockOptions, Highlight, MarkdownExtension } from "@kind-ui/agent-ui/core";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { CodeBlock } from "../../../../src/react/code-block.js";
import {
  Markdown,
  type MarkdownCodeProps,
  type MarkdownImageProps,
  type MarkdownInlineCodeProps,
  type MarkdownLinkProps,
} from "../../../../src/react/markdown.js";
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

function Stream({ text = longAnswer, added }: { text?: string; added?: MarkdownExtension[] }) {
  const [{ engine, records }] = useState(() => recordedEngine(added));
  const [state, setState] = useState({ source: "", streaming: true });
  useEffect(() => {
    Object.assign(window, {
      kindMarkdown: {
        source: text,
        records,
        append: (chunk: string) =>
          flushSync(() => setState((current) => ({ ...current, source: current.source + chunk }))),
        finish: () => flushSync(() => setState((current) => ({ ...current, streaming: false }))),
      },
    });
  }, [records, text]);
  return (
    <Markdown
      className={frame}
      source={state.source}
      streaming={state.streaming}
      engine={engine}
      extensions={added}
    />
  );
}

const renders: string[] = [];

function HostLink({ href, source, title, text, children }: MarkdownLinkProps) {
  renders.push(source);
  const to = resolveReference(source) ?? href;
  return to ? (
    <a href={to} title={title} data-text={text}>
      {children}
    </a>
  ) : (
    <s>{children}</s>
  );
}

function HostImage({ src, alt, title, linked }: MarkdownImageProps) {
  renders.push(alt);
  const image = <img src={src} alt={alt} title={title} />;
  return linked ? image : <button type="button">{image}</button>;
}

function HostInlineCode({ code, linked }: MarkdownInlineCodeProps) {
  const to = linked ? undefined : resolveReference(code);
  return to ? (
    <a href={to}>
      <code>{code}</code>
    </a>
  ) : (
    <code>{code}</code>
  );
}

function HostCode({ meta, ...code }: MarkdownCodeProps) {
  return (
    <figure>
      <figcaption>{meta}</figcaption>
      <CodeBlock aria-label="Code" {...code} />
    </figure>
  );
}

function References() {
  const [{ source, streaming }, setState] = useState({ source: references, streaming: false });
  useEffect(() => {
    Object.assign(window, {
      kindMarkdown: {
        renders,
        append: (chunk: string) =>
          flushSync(() => setState((current) => ({ source: current.source + chunk, streaming: true }))),
      },
    });
  }, []);
  return (
    <Markdown
      className={frame}
      source={source}
      streaming={streaming}
      components={{ link: HostLink, image: HostImage, inlineCode: HostInlineCode, code: HostCode }}
    />
  );
}

function Highlighted() {
  const [{ highlight, requests }] = useState(deferredHighlight);
  const [code, setCode] = useState("const a = 1;");
  useEffect(() => {
    Object.assign(window, {
      kindCode: { requests, setCode: (next: string) => flushSync(() => setCode(next)) },
    });
  }, [requests]);
  return <CodeBlock aria-label="Code" className={frame} code={code} language="ts" highlight={highlight} />;
}

function Streaming({ highlight }: { highlight?: Highlight }) {
  const [code, setCode] = useState("");
  useEffect(() => {
    Object.assign(window, {
      kindCode: { append: (chunk: string) => flushSync(() => setCode((current) => current + chunk)) },
    });
  }, []);
  return (
    <CodeBlock
      aria-label="Code"
      className={frame}
      code={code}
      language="ts"
      highlight={highlight}
      streaming
      lineNumbers
    />
  );
}

export const cases = {
  "toggle-code-header": () => <ToggleCodeHeader />,
  "toggle-code-diagram": () => <ToggleCodeDiagram header />,
  "toggle-headerless-code-diagram": () => <ToggleCodeDiagram header={false} />,
  "remove-fullscreen-diagram": () => <ToggleCodeDiagram header renderDiagram={drawDiagram} />,
  stream: () => <Stream />,
  extensions: () => <Stream text={mathAndDiagrams} added={extensions} />,
  answer: () => <Markdown className={frame} source={answer} />,
  unsafe: () => <Markdown className={frame} source={unsafe} />,
  table: () => <Markdown className="m-4 w-80" source={wideTable} />,
  details: () => <Markdown className={frame} source={details} />,
  components: () => <References />,
  highlight: () => <Highlighted />,
  "code-stream": () => <Streaming />,
  shiki: () => <Streaming highlight={shikiHighlight} />,
};

function ToggleCodeHeader() {
  const [header, setHeader] = useState(false);
  useEffect(() => {
    Object.assign(window, { toggleCodeHeader: () => flushSync(() => setHeader((value) => !value)) });
  }, []);
  return <CodeBlock header={header} code={"console.log('line');\n".repeat(60)} />;
}

const failedDiagram: CodeBlockOptions["diagram"] = async () => {
  throw new Error("This source is not a diagram");
};

const drawDiagram: CodeBlockOptions["diagram"] = async () =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8"/></svg>';

function ToggleCodeDiagram({
  header,
  renderDiagram,
}: {
  header: boolean;
  renderDiagram?: CodeBlockOptions["diagram"];
}) {
  const [diagram, setDiagram] = useState(Boolean(renderDiagram));
  useEffect(() => {
    Object.assign(window, { toggleCodeDiagram: () => flushSync(() => setDiagram((value) => !value)) });
  }, []);
  return (
    <CodeBlock
      header={header}
      diagram={diagram ? (renderDiagram ?? failedDiagram) : undefined}
      code={"console.log('line');\n".repeat(60)}
    />
  );
}
