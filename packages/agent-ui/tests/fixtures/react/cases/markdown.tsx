import type { Highlight, MarkdownExtension } from "@kind-ui/agent-ui/core";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { CodeBlock } from "../../../../src/react/code-block.js";
import { Markdown } from "../../../../src/react/markdown.js";
import {
  answer,
  deferredHighlight,
  extensions,
  longAnswer,
  mathAndDiagrams,
  recordedEngine,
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
  stream: () => <Stream />,
  extensions: () => <Stream text={mathAndDiagrams} added={extensions} />,
  answer: () => <Markdown className={frame} source={answer} />,
  unsafe: () => <Markdown className={frame} source={unsafe} />,
  table: () => <Markdown className="m-4 w-80" source={wideTable} />,
  highlight: () => <Highlighted />,
  "code-stream": () => <Streaming />,
  shiki: () => <Streaming highlight={shikiHighlight} />,
};
