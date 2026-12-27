import type { StepStatus } from "@kind-ui/agent-ui";
import { useEffect, useState } from "react";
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
} from "../../../../src/react/step.js";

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
  const [rows, setRows] = useState(initial);
  useEffect(() => {
    Object.assign(window, {
      kindSteps: {
        setStatus: (id: string, status: StepStatus) =>
          setRows((all) => all.map((row) => (row.id === id ? { ...row, status } : row))),
        remove: (id: string) => setRows((all) => all.filter((row) => row.id !== id)),
      },
    });
  }, []);
  return (
    <StepList aria-label="Agent steps" className="w-96 p-4">
      {rows.map((row) => (
        <Step key={row.id} status={row.status} durationSeconds={row.duration} kind="tool">
          <StepListItem value={row.id} render={<StepTrigger />}>
            <StepIcon />
            <StepTitle>{row.title}</StepTitle>
            {row.meta ? <StepMeta>{row.meta}</StepMeta> : null}
          </StepListItem>
          <StepContent>
            <p>{row.body}</p>
          </StepContent>
          <StepChildren />
        </Step>
      ))}
    </StepList>
  );
}

function Single({ motion, title, lazy }: { motion: "reduced" | "none"; title: string; lazy?: boolean }) {
  const [status, setStatus] = useState<StepStatus>("pending");
  useEffect(() => {
    Object.assign(window, { kindStep: { setStatus } });
  }, []);
  return (
    <Step motion={motion} status={status} lazy={lazy}>
      <StepTrigger>
        <StepIcon />
        <StepTitle>{title}</StepTitle>
      </StepTrigger>
      <StepContent>{lazy ? <input aria-label="Note" /> : <p>Step details.</p>}</StepContent>
    </Step>
  );
}

export const cases = {
  list: () => <Steps />,
  reduced: () => <Single motion="reduced" title="Reduced" />,
  none: () => <Single motion="none" title="Instant" />,
  lazy: () => <Single motion="none" title="Deferred details" lazy />,
  elapsed: () => (
    <Step
      className="w-96 max-w-full"
      status="running"
      startedAt={new Date(Date.now() - 58_000).toISOString()}
    >
      <StepTrigger>
        <StepIcon />
        <StepTitle>Read the logs</StepTitle>
        <StepMeta />
      </StepTrigger>
      <StepContent>Checking the last deploy for errors.</StepContent>
    </Step>
  ),
};
