import { basicCatalog } from "@kind-ui/agent-ui/experimental/genui";
import { kindCatalog, kindReaders } from "@kind-ui/agent-ui/experimental/genui/kind";
import type { SurfaceData } from "@kind-ui/agent-ui/experimental/genui/surface";
import type { AgentAction } from "@ui-sdk/react/agent";
import { useState } from "react";
import { flushSync } from "react-dom";
import { basicBlocks } from "../../../../src/react/genui/blocks.basic.js";
import { kindBlocks } from "../../../../src/react/genui/blocks.kind.js";
import { Surface } from "../../../../src/react/genui/surface.js";
import { expose } from "../../shared/expose.js";
import {
  actionHost,
  booking,
  designs,
  examples,
  messagesRecord,
  mixed,
  rows,
  streamOf,
  updateRow,
} from "../../shared/genui.js";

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
      kinds: steps.map((message) => Object.keys(message as object).find((key) => key !== "version")),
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

const host = actionHost();
export const allow = (step: AgentAction) => !step.confirm || host.agent.permit;

function Action({ readOnly: startReadOnly = false }: { readOnly?: boolean }) {
  const [{ onAction, handle, agent }] = useState(() => host);
  const [readOnly, setReadOnly] = useState(startReadOnly);
  expose({ kindAgent: agent, kindGenui: { ...handle, reply: () => flushSync(() => setReadOnly(true)) } });
  return (
    <div className={page}>
      <Surface id="surface" data={booking} onAction={onAction} readOnly={readOnly} />
    </div>
  );
}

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

function Messages() {
  const [record] = useState(messagesRecord);
  expose({ kindRecord: record });
  return (
    <div className={page}>
      <Surface
        id="surface"
        data={{ messages: (window as { kindMessages?: unknown[] }).kindMessages ?? [] }}
        onAction={(action) => {
          record.actions.push(action);
        }}
        onError={(error) => record.errors.push(error)}
        openUrl={(url) => record.opened.push(url)}
      />
    </div>
  );
}

const blocks = { ...basicBlocks, ...kindBlocks };
const catalogs = [basicCatalog, kindCatalog];

function Mixed({ data = mixed }: { data?: SurfaceData | undefined }) {
  return (
    <div className={page}>
      <Surface
        id="surface"
        data={data}
        catalogs={catalogs}
        readers={kindReaders}
        blocks={blocks}
        onAction={() => {}}
      />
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
  messages: () => <Messages />,
  mixed: () => <Mixed />,
  design: (params: URLSearchParams) => <Mixed data={designs[params.get("name") ?? ""]} />,
};
