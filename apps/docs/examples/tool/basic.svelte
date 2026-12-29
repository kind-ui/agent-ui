<script lang="ts">
  import { fromUIMessagePart, type ToolTitles } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { Tool } from "@/components/ui/svelte/tool/index.js";

  const parts = [
    {
      type: "tool-search_docs",
      toolCallId: "call_1",
      state: "output-available",
      input: { query: "retry with backoff" },
      output: { hits: 3, top: "guides/retries.md" },
    },
    {
      type: "tool-run_tests",
      toolCallId: "call_2",
      state: "input-available",
      input: { filter: "client" },
    },
    {
      type: "tool-delete_branch",
      toolCallId: "call_3",
      state: "approval-requested",
      input: { branch: "old-retry" },
      approval: { id: "approval_1" },
    },
    {
      type: "tool-fetch_url",
      toolCallId: "call_4",
      state: "output-error",
      input: { url: "https://example.com/status" },
      errorText: "Request timed out after 30 s.",
    },
  ] as const;

  // Titles in words, set once per tool name: a function follows the call's status.
  const toolTitles: ToolTitles = {
    search_docs: ({ input }) => `Searched the docs for “${(input as { query: string }).query}”`,
    run_tests: ({ status }) => (status === "complete" ? "Ran the client tests" : "Running the client tests"),
    delete_branch: ({ input }) => `Delete the \`${(input as { branch: string }).branch}\` branch`,
    fetch_url: "Check the status page",
  };

  // How long each finished call took, which the host knows from its own timing.
  const durations: Record<string, number> = { call_1: 1.2, call_4: 30 };

  let approved = $state<boolean>();

  const steps = $derived(
    parts.flatMap((part, index) => {
      const answered =
        part.state === "approval-requested" && approved !== undefined
          ? { ...part, state: "approval-responded" as const, approval: { id: part.approval.id, approved } }
          : part;
      const mapped = fromUIMessagePart(answered, { messageId: "message_1", index, toolTitles });
      return mapped?.type === "step" && mapped.step.kind === "tool"
        ? [{ step: mapped.step, duration: durations[part.toolCallId] }]
        : [];
    }),
  );
</script>

<div class="flex flex-col gap-1">
  {#each steps as { step, duration } (step.id)}
    <Tool
      call={step.call}
      error={step.error}
      detail={step.call.name === "search_docs" ? "3 pages" : undefined}
      durationSeconds={duration}
      onApprove={() => {
        approved = true;
      }}
      onDeny={() => {
        approved = false;
      }}
    />
  {/each}
</div>
