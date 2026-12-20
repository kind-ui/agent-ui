import type { Answers, Question as QuestionData } from "@kind-ui/agent-ui";
import { createSignal } from "solid-js";
import { Question } from "@/components/ui/solid/question";

const questions: QuestionData[] = [
  { id: "email", prompt: "Email", kind: "text", format: "email", required: true },
  { id: "seats", prompt: "Seats", kind: "number", integer: true, min: 1, max: 50, required: true },
  { id: "notify", prompt: "Email me when it's done", kind: "boolean" },
  { id: "key", prompt: "API key", kind: "secret", required: true, min: 8 },
];

export default function QuestionFieldsExample() {
  const [submitted, setSubmitted] = createSignal<Answers>();
  return (
    <Question
      label="Report settings"
      description="Reports asks for these settings."
      questions={questions}
      submitted={submitted()}
      skipLabel="Decline"
      onSubmit={(answers) => setSubmitted(answers)}
      onSkip={() => setSubmitted({})}
      onCancel={() => setSubmitted({})}
    />
  );
}
