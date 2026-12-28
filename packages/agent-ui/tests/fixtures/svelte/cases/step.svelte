<script module lang="ts">
  export const variants = ["list", "reduced", "none", "disclosure", "lazy"];
</script>

<script lang="ts">
  import type { StepStatus } from "@kind-ui/agent-ui";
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
  } from "../../../../src/svelte/step/index.js";
  import { Markdown } from "../../../../src/svelte/markdown/index.js";
  import { disclosure } from "../../shared/disclosure.js";
  import { answer } from "../../shared/markdown.js";
  import { expose } from "../../shared/expose.js";

  type Row = { id: string; title: string; status: StepStatus; meta?: string; body: string; duration?: number };

  let { variant, params }: { variant: string; params: URLSearchParams } = $props();
  const open = $derived(disclosure(params));

  let rows: Row[] = $state.raw([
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
  ]);
  let status: StepStatus = $state("pending");

  expose({
    kindSteps: {
      setStatus: (id: string, next: StepStatus) =>
        (rows = rows.map((row) => (row.id === id ? { ...row, status: next } : row))),
      remove: (id: string) => (rows = rows.filter((row) => row.id !== id)),
    },
    kindStep: { setStatus: (next: StepStatus) => (status = next) },
  });
</script>

{#if variant === "list"}
  <StepList aria-label="Agent steps" class="w-96 p-4">
    {#each rows as row (row.id)}
      <Step status={row.status} durationSeconds={row.duration} kind="tool">
        <StepListItem value={row.id}>
          {#snippet render({ props }: { props: Record<string, unknown> })}
            <StepTrigger {...props}>
              <StepIcon
              /><StepTitle>{row.title}</StepTitle
              >{#if row.meta}<StepMeta>{row.meta}</StepMeta>{/if}
            </StepTrigger>
          {/snippet}
        </StepListItem
        ><StepContent>
          <p>{row.body}</p>
        </StepContent
        ><StepChildren />
      </Step>
    {/each}
  </StepList>
{:else if variant === "disclosure"}
  <div data-disclosure-scope="" data-kind-motion={open.scope} class="w-[36rem] max-w-full p-4">
    <Step status="complete" motion={open.motion}>
      <StepTrigger>
        <StepIcon
        /><StepTitle>Read the retry helper</StepTitle>
      </StepTrigger
      ><StepContent>
        <Markdown source={answer}
        /><Step status="complete">
          <StepTrigger>
            <StepIcon
            /><StepTitle>Check the delays</StepTitle>
          </StepTrigger
          ><StepContent>
            <p>Each delay doubles.</p>
          </StepContent>
        </Step>
      </StepContent>
    </Step>
  </div>
{:else}
  <Step motion={variant === "reduced" ? "reduced" : "none"} {status} lazy={variant === "lazy"}>
    <StepTrigger>
      <StepIcon
      /><StepTitle>{variant === "lazy" ? "Deferred details" : variant === "reduced" ? "Reduced" : "Instant"}</StepTitle>
    </StepTrigger
    ><StepContent>
      {#if variant === "lazy"}<input aria-label="Note" />{:else}<p>Step details.</p>{/if}
    </StepContent>
  </Step>
{/if}
