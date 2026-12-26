import type { DiffFile, DiffThread } from "@kind-ui/agent-ui";
import type { DiffView } from "@kind-ui/agent-ui/core";
import { createMemo, createSignal, For, onSettled } from "solid-js";
import { Diff } from "../../../../src/solid/diff.js";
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
    <div class="flex w-[48rem] max-w-full flex-col gap-6 p-6">
      <For each={frames}>
        {(frame) => (
          <Diff id={frame.id} files={frame.files} defaultOpen={frame.open} onKeep={noop} onUndo={noop} />
        )}
      </For>
    </div>
  );
}

function Live(props: { initial: DiffFile[]; open?: string[] }) {
  const [list, setList] = createSignal(props.initial);
  let current = props.initial;
  const host = createDiffHost(
    () => current,
    (next) => {
      current = next;
      setList(next);
    },
  );
  onSettled(() => expose({ kindDiff: host.handle }));
  return (
    <div class="flex w-[48rem] max-w-full flex-col gap-4 p-6">
      <button type="button">Before</button>
      <Diff
        id="live"
        files={list()}
        defaultOpen={props.open}
        onKeep={host.onKeep}
        onUndo={host.onUndo}
        onOpenChange={host.onOpenChange}
      />
      <button type="button">After</button>
    </div>
  );
}

function Budget(props: { params: URLSearchParams }) {
  const count = Number(props.params.get("lines") ?? 10);
  const [extra, setExtra] = createSignal(0);
  onSettled(() => expose({ kindDiffStream: () => setExtra((n) => n + 1) }));
  const file = createMemo(() => bigPatch(count, extra()));
  return (
    <div class="w-[48rem] p-6">
      <Diff id="budget" files={[file()]} />
    </div>
  );
}

function View(props: { params: URLSearchParams }) {
  const { params } = props;
  const file = viewFile(params);
  const { requests, highlight } = createHighlighter();
  const views: DiffView[] = [];
  onSettled(() => expose({ kindDiffView: { requests, views } }));
  return (
    <div class="w-[56rem] max-w-full p-6">
      <Diff
        id="view"
        files={params.has("several") ? [file, files.signIn] : [file]}
        defaultOpen={[file.path]}
        defaultView={viewOf(params)}
        onViewChange={(view) => views.push(view)}
        onKeep={params.has("review") ? noop : undefined}
        highlight={highlight}
      />
    </div>
  );
}

function Comments() {
  const [threads, setThreads] = createSignal<DiffThread[]>(commentThreads);
  let current = commentThreads;
  const host = createCommentHost(
    () => current,
    (next) => {
      current = next;
      setThreads(next);
    },
  );
  onSettled(() => expose({ kindDiffComments: host.handle }));
  return (
    <div class="flex w-[48rem] max-w-full flex-col gap-4 p-6">
      <Diff
        id="comments"
        files={[files.signIn]}
        threads={threads()}
        onComment={host.onComment}
        onResolve={host.onResolve}
      />
    </div>
  );
}

function Large(props: { params: URLSearchParams }) {
  const file = largeFile(Number(props.params.get("lines") ?? 5000));
  return (
    <div class="w-[48rem] p-6">
      <Diff
        id="large"
        files={[file]}
        defaultOpen={[file.path]}
        onComment={props.params.has("comment") ? noop : undefined}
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
