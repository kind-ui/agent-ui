<script lang="ts">
  import type { Answers, Question as QuestionData } from "@kind-ui/agent-ui";
  import { Question } from "@/components/ui/svelte/question/index.js";

  const questions: QuestionData[] = [
    { id: "email", prompt: "Email", kind: "text", format: "email", required: true },
    { id: "seats", prompt: "Seats", kind: "number", integer: true, min: 1, max: 50, required: true },
    { id: "notify", prompt: "Email me when it's done", kind: "boolean" },
    { id: "key", prompt: "API key", kind: "secret", required: true, min: 8 },
  ];

  let submitted: Answers | undefined = $state.raw();
</script>

<Question
  label="Report settings"
  description="Reports asks for these settings."
  {questions}
  {submitted}
  skipLabel="Decline"
  onSubmit={(answers: Answers) => (submitted = answers)}
  onSkip={() => (submitted = {})}
  onCancel={() => (submitted = {})}
/>
