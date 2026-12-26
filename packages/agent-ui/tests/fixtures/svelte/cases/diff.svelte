<script module lang="ts">
  export const variants = ["all", "live", "single", "no-line-numbers", "stream", "budget", "view", "split", "long", "comments", "large"];
</script>

<script lang="ts">
  import type { DiffFile, DiffThread } from "@kind-ui/agent-ui";
  import type { DiffView } from "@kind-ui/agent-ui/core";
  import { Diff } from "../../../../src/svelte/diff/index.js";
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

  let { variant, params }: { variant: string; params: URLSearchParams } = $props();

  const noop = () => new Promise<void>(() => {});

  const live = (): { initial: DiffFile[]; open?: string[] } => {
    if (variant === "single") return { initial: [files.packageJson] };
    if (variant === "no-line-numbers") return { initial: [files.edited] };
    if (variant === "stream") return { initial: [files.signIn, streamedSession(4)], open: [files.session.path] };
    return { initial: run, open: [files.signIn.path] };
  };

  const start = live();
  let list: DiffFile[] = $state.raw(start.initial);
  const host = createDiffHost(
    () => list,
    (next) => (list = next),
  );

  let threads: DiffThread[] = $state.raw(commentThreads);
  const comments = createCommentHost(
    () => threads,
    (next) => (threads = next),
  );
  const large = $derived(variant === "large" ? largeFile(Number(params.get("lines") ?? 5000)) : undefined);

  const count = $derived(Number(params.get("lines") ?? 10));
  let extra = $state(0);
  const big = $derived([bigPatch(count, extra)]);

  const { requests, highlight } = createHighlighter();
  const views: DiffView[] = [];
  const viewParams = $derived(viewCases[variant] ?? params);
  const viewed = $derived(viewFile(viewParams));
  const isView = $derived(variant === "view" || variant in viewCases);

  const handles = () =>
    isView ? { kindDiffView: { requests, views } } : variant === "budget" ? { kindDiffStream: () => extra++ } : variant === "comments" ? { kindDiffComments: comments.handle } : variant === "all" || variant === "large" ? {} : { kindDiff: host.handle };
  expose(handles());
</script>

{#if variant === "all"}
  <div class="flex w-[48rem] max-w-full flex-col gap-6 p-6">
    {#each frames as frame (frame.id)}
      <Diff id={frame.id} files={frame.files} defaultOpen={frame.open} onKeep={noop} onUndo={noop} />
    {/each}
  </div>
{:else if variant === "budget"}
  <div class="w-[48rem] p-6"><Diff id="budget" files={big} /></div>
{:else if variant === "comments"}
  <div class="flex w-[48rem] max-w-full flex-col gap-4 p-6">
    <Diff
      id="comments"
      files={[files.signIn]}
      {threads}
      onComment={comments.onComment}
      onResolve={comments.onResolve}
    />
  </div>
{:else if large}
  <div class="w-[48rem] p-6">
    <Diff id="large" files={[large]} defaultOpen={[large.path]} onComment={params.has("comment") ? noop : undefined} />
  </div>
{:else if isView}
  <div class="w-[56rem] max-w-full p-6">
    <Diff
      id="view"
      files={viewParams.has("several") ? [viewed, files.signIn] : [viewed]}
      defaultOpen={[viewed.path]}
      defaultView={viewOf(viewParams)}
      onKeep={viewParams.has("review") ? noop : undefined}
      {highlight}
      onViewChange={(view) => views.push(view)}
    />
  </div>
{:else}
  <div class="flex w-[48rem] max-w-full flex-col gap-4 p-6">
    <button type="button">Before</button>
    <Diff
      id="live"
      files={list}
      defaultOpen={start.open}
      onKeep={host.onKeep}
      onUndo={host.onUndo}
      onOpenChange={host.onOpenChange}
    />
    <button type="button">After</button>
  </div>
{/if}
