import type { SurfaceData } from "@kind-ui/agent-ui/genui";
import { useState } from "react";
import { flushSync } from "react-dom";
import { Surface } from "../../../../src/react/genui/surface.js";
import { expose } from "../../shared/expose.js";
import { actionHost, booking, examples, rows, streamOf, updateRow } from "../../shared/genui.js";

const page = "flex w-full max-w-[40rem] flex-col gap-4 p-6";

function Example({ name }: { name: string }) {
  const messages = examples[name] ?? [];
  return (
    <div className={page}>
      <Surface id="surface" data={{ messages }} onAction={() => {}} />
    </div>
  );
}

function Stream({ name }: { name: string }) {
  const steps = streamOf(examples[name] ?? []);
  const [count, setCount] = useState(0);
  const [streaming, setStreaming] = useState(true);
  expose({
    kindGenui: {
      steps: steps.length,
      step: () => flushSync(() => setCount((count) => Math.min(count + 1, steps.length))),
      finish: () => flushSync(() => setStreaming(false)),
    },
  });
  return (
    <div className={page}>
      <p id="above">Above the surface</p>
      <Surface
        id="surface"
        data={{ messages: steps.slice(0, count) }}
        streaming={streaming}
        onAction={() => {}}
      />
    </div>
  );
}

function Rows({ count }: { count: number }) {
  const [data, setData] = useState<SurfaceData>(() => rows(count));
  expose({
    kindGenui: {
      update: (index: number, name: string) =>
        flushSync(() => setData((data) => updateRow(data, index, name))),
    },
  });
  return (
    <div className={page}>
      <Surface id="surface" data={data} />
    </div>
  );
}

function Action({ readOnly: startReadOnly = false }: { readOnly?: boolean }) {
  const [{ onAction, handle }] = useState(actionHost);
  const [readOnly, setReadOnly] = useState(startReadOnly);
  expose({ kindGenui: { ...handle, reply: () => flushSync(() => setReadOnly(true)) } });
  return (
    <div className={page}>
      <Surface id="surface" data={booking} onAction={onAction} readOnly={readOnly} />
    </div>
  );
}

// Two answers, each with a surface: only the one in the latest answer on the shown branch takes input.
function Turns() {
  const [{ onAction, handle }] = useState(actionHost);
  const [live, setLive] = useState(1);
  expose({
    kindGenui: {
      ...handle,
      reply: () => flushSync(() => setLive(-1)),
      branch: (index: number) => flushSync(() => setLive(index)),
    },
  });
  return (
    <div className={page}>
      {[0, 1].map((index) => (
        <Surface
          key={index}
          id={`surface-${index}`}
          label={`Answer ${index + 1}`}
          data={booking}
          onAction={onAction}
          readOnly={live !== index}
        />
      ))}
    </div>
  );
}

export const cases = {
  example: (params: URLSearchParams) => <Example name={params.get("name") ?? ""} />,
  stream: (params: URLSearchParams) => <Stream name={params.get("name") ?? ""} />,
  rows: (params: URLSearchParams) => <Rows count={Number(params.get("n") ?? 10)} />,
  action: () => <Action />,
  "read-only": () => <Action readOnly />,
  turns: () => <Turns />,
};
