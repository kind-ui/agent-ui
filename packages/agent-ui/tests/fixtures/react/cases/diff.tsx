import type { DiffFile, DiffThread } from "@kind-ui/agent-ui";
import type { DiffView } from "@kind-ui/agent-ui/core";
import { useEffect, useMemo, useState } from "react";
import { Diff } from "../../../../src/react/diff.js";
import {
  bigPatch,
  commentThreads,
  createCommentHost,
  createDiffHost,
  createHighlighter,
  files,
  frames,
  largeFile,
  run,
  streamedSession,
  viewCases,
  viewFile,
  viewOf,
} from "../../shared/diff.js";
import { expose } from "../../shared/expose.js";

const noop = () => new Promise<void>(() => {});

function Frames() {
  return (
    <div className="flex w-[48rem] max-w-full flex-col gap-6 p-6">
      {frames.map((frame) => (
        <Diff
          key={frame.id}
          id={frame.id}
          files={frame.files}
          defaultOpen={frame.open}
          onKeep={noop}
          onUndo={noop}
        />
      ))}
    </div>
  );
}

function Live({ initial, open }: { initial: DiffFile[]; open?: string[] }) {
  const [list, setList] = useState(initial);
  // One host per mount, exposed from an effect, so StrictMode's second render doesn't swap it for another.
  const [host] = useState(() => {
    let current = initial;
    return createDiffHost(
      () => current,
      (next) => {
        current = next;
        setList(next);
      },
    );
  });
  useEffect(() => expose({ kindDiff: host.handle }), [host]);
  return (
    <div className="flex w-[48rem] max-w-full flex-col gap-4 p-6">
      <button type="button">Before</button>
      <Diff
        id="live"
        files={list}
        defaultOpen={open}
        onKeep={host.onKeep}
        onUndo={host.onUndo}
        onOpenChange={host.onOpenChange}
      />
      <button type="button">After</button>
    </div>
  );
}

function Budget({ params }: { params: URLSearchParams }) {
  const count = Number(params.get("lines") ?? 10);
  const [extra, setExtra] = useState(0);
  useEffect(() => expose({ kindDiffStream: () => setExtra((n) => n + 1) }), []);
  const file = useMemo(() => bigPatch(count, extra), [count, extra]);
  return (
    <div className="w-[48rem] p-6">
      <Diff id="budget" files={[file]} />
    </div>
  );
}

function View({ params }: { params: URLSearchParams }) {
  const [file] = useState(() => viewFile(params));
  const [highlighter] = useState(createHighlighter);
  const [views] = useState<DiffView[]>(() => []);
  useEffect(() => expose({ kindDiffView: { requests: highlighter.requests, views } }), [highlighter, views]);
  return (
    <div className="w-[56rem] max-w-full p-6">
      <Diff
        id="view"
        files={params.has("several") ? [file, files.signIn] : [file]}
        defaultOpen={[file.path]}
        defaultView={viewOf(params)}
        onViewChange={(view) => views.push(view)}
        onKeep={params.has("review") ? noop : undefined}
        highlight={highlighter.highlight}
      />
    </div>
  );
}

function Comments() {
  const [threads, setThreads] = useState<DiffThread[]>(commentThreads);
  const [host] = useState(() => {
    let current = commentThreads;
    return createCommentHost(
      () => current,
      (next) => {
        current = next;
        setThreads(next);
      },
    );
  });
  useEffect(() => expose({ kindDiffComments: host.handle }), [host]);
  return (
    <div className="flex w-[48rem] max-w-full flex-col gap-4 p-6">
      <Diff
        id="comments"
        files={[files.signIn]}
        threads={threads}
        onComment={host.onComment}
        onResolve={host.onResolve}
      />
    </div>
  );
}

function Large({ params }: { params: URLSearchParams }) {
  const [file] = useState(() => largeFile(Number(params.get("lines") ?? 5000)));
  return (
    <div className="w-[48rem] p-6">
      <Diff
        id="large"
        files={[file]}
        defaultOpen={[file.path]}
        onComment={params.has("comment") ? noop : undefined}
      />
    </div>
  );
}

export const cases = {
  view: (params: URLSearchParams) => <View params={params} />,
  split: () => <View params={viewCases.split as URLSearchParams} />,
  long: () => <View params={viewCases.long as URLSearchParams} />,
  all: () => <Frames />,
  live: () => <Live initial={run} open={[files.signIn.path]} />,
  single: () => <Live initial={[files.packageJson]} />,
  "no-line-numbers": () => <Live initial={[files.edited]} />,
  stream: () => <Live initial={[files.signIn, streamedSession(4)]} open={[files.session.path]} />,
  budget: (params: URLSearchParams) => <Budget params={params} />,
  comments: () => <Comments />,
  large: (params: URLSearchParams) => <Large params={params} />,
};
