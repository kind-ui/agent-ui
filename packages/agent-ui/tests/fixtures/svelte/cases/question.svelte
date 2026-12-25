<script module lang="ts">
  import type { AgentAction } from "@ui-sdk/svelte/agent";
  import { questionHost } from "../../shared/question.js";

  const { host, submit, skip, cancel } = questionHost();

  export const variants = ["all", "steps", "reduced", "refused", "typed"];
  export const allow = (step: AgentAction) => !step.confirm || host.permit;
</script>

<script lang="ts">
  import type { Answers } from "@kind-ui/agent-ui";
  import { Question } from "../../../../src/svelte/question/index.js";
  import { expose } from "../../shared/expose.js";
  import { deployQuestions, steppedQuestions, typedQuestions } from "../../shared/question.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  let submitted: Answers | undefined = $state.raw();
  let value: Answers = $state.raw({ env: "staging" });
  let refusing = $state(true);

  expose({
    kindHost: host,
    kindQuestion: { record: (next: Answers | undefined) => (submitted = next) },
    kindRefuse: (next: boolean) => (refusing = next),
  });
</script>

{#if variant === "all" || variant === "steps" || variant === "reduced"}
  <div class="flex w-[28rem] max-w-full flex-col gap-4 p-6">
    <p id="above">Above</p
    ><Question
      id="deploy"
      label="Deploy questions"
      questions={variant === "steps" ? steppedQuestions : deployQuestions}
      stepByStep={variant === "steps"}
      {submitted}
      onSubmit={submit}
      onSkip={skip}
      motion={variant === "reduced" ? "reduced" : undefined}
    /><p id="below">Below</p>
  </div>
{:else if variant === "refused"}
  <div class="flex w-[28rem] flex-col gap-4 p-6">
    <Question
      id="deploy"
      label="Deploy questions"
      questions={deployQuestions}
      bind:value={
        () => value,
        (next) => {
          if (!refusing) value = next;
        }
      }
      onSubmit={submit}
    />
  </div>
{:else if variant === "typed"}
  <div class="flex w-[28rem] max-w-full flex-col gap-4 p-6">
    <Question
      id="typed"
      label="Report settings"
      description="Reports server asks for these settings."
      questions={typedQuestions}
      {submitted}
      onSubmit={submit}
      onSkip={skip}
      onCancel={cancel}
      skipLabel="Decline"
    />
  </div>
{/if}
