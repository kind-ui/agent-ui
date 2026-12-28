import type { StepStatus } from "@kind-ui/agent-ui";
import { createSignal, For, onSettled, Show } from "solid-js";
import { Markdown } from "../../../../src/solid/markdown.js";
import {
  Step,
  StepChildren,
  StepContent,
  StepIcon,
  StepList,
  StepListItem,
  StepMeta,
  StepTitle,
  StepTrigger,
} from "../../../../src/solid/step.js";
import { disclosure } from "../../shared/disclosure.js";
import { expose } from "../../shared/expose.js";
import { answer } from "../../shared/markdown.js";

type Row = { id: string; title: string; status: StepStatus; meta?: string; body: string; duration?: number };

const initial: Row[] = [
  {
    id: "plan",
    title: "Plan the answer",
    status: "complete",
    meta: "2s",
    body: "Split the question into three lookups.",
  },
  {
    id: "search",
    title: "Search the web",
    status: "running",
    meta: "3s",
    duration: 3,
    body: "Querying three sources for recent releases.",
  },
  { id: "approve", title: "Run deploy script", status: "awaiting-input", body: "Waiting for approval." },
  { id: "fetch", title: "Fetch changelog", status: "error", meta: "1s", body: "Request failed with 503." },
  { id: "draft", title: "Draft the summary", status: "pending", body: "Collapsed text: kumquat." },
  { id: "old", title: "Old attempt", status: "cancelled", body: "Stopped by the user." },
];

function Steps() {
  const [rows, setRows] = createSignal(initial);
  onSettled(() =>
    expose({
      kindSteps: {
        setStatus: (id: string, status: StepStatus) =>
          setRows((all) => all.map((row) => (row.id === id ? { ...row, status } : row))),
        remove: (id: string) => setRows((all) => all.filter((row) => row.id !== id)),
      },
    }),
  );
  return (
    <StepList aria-label="Agent steps" class="w-96 p-4">
      <For each={rows()} keyed={(row) => row.id}>
        {(row) => (
          <Step status={row().status} durationSeconds={row().duration} kind="tool">
            <StepListItem value={row().id} render={StepTrigger}>
              <StepIcon />
              <StepTitle>{row().title}</StepTitle>
              <Show when={row().meta}>
                <StepMeta>{row().meta}</StepMeta>
              </Show>
            </StepListItem>
            <StepContent>
              <p>{row().body}</p>
            </StepContent>
            <StepChildren />
          </Step>
        )}
      </For>
    </StepList>
  );
}

function Single(props: { motion: "reduced" | "none"; title: string; lazy?: boolean }) {
  const [status, setStatus] = createSignal<StepStatus>("pending");
  onSettled(() => expose({ kindStep: { setStatus } }));
  return (
    <Step motion={props.motion} status={status()} lazy={props.lazy}>
      <StepTrigger>
        <StepIcon />
        <StepTitle>{props.title}</StepTitle>
      </StepTrigger>
      <StepContent>
        <Show when={props.lazy} fallback={<p>Step details.</p>}>
          <input aria-label="Note" />
        </Show>
      </StepContent>
    </Step>
  );
}

function Disclosure(props: { params: URLSearchParams }) {
  const open = disclosure(props.params);
  return (
    <div data-kind-motion={open.scope} data-disclosure-scope="" class="w-[36rem] max-w-full p-4">
      <Step status="complete" motion={open.motion}>
        <StepTrigger>
          <StepIcon />
          <StepTitle>Read the retry helper</StepTitle>
        </StepTrigger>
        <StepContent>
          <Markdown source={answer} />
          <Step status="complete">
            <StepTrigger>
              <StepIcon />
              <StepTitle>Check the delays</StepTitle>
            </StepTrigger>
            <StepContent>
              <p>Each delay doubles.</p>
            </StepContent>
          </Step>
        </StepContent>
      </Step>
    </div>
  );
}

export const cases = {
  list: () => <Steps />,
  disclosure: (params: URLSearchParams) => <Disclosure params={params} />,
  reduced: () => <Single motion="reduced" title="Reduced" />,
  none: () => <Single motion="none" title="Instant" />,
  lazy: () => <Single motion="none" title="Deferred details" lazy />,
};
