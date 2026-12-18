<script setup lang="ts">
import type { Answers, Question as QuestionData } from "@kind-ui/agent-ui";
import { ref } from "vue";
import { Question } from "@/components/ui/vue/question";

const questions: QuestionData[] = [
  { id: "email", prompt: "Email", kind: "text", format: "email", required: true },
  { id: "seats", prompt: "Seats", kind: "number", integer: true, min: 1, max: 50, required: true },
  { id: "notify", prompt: "Email me when it's done", kind: "boolean" },
  { id: "key", prompt: "API key", kind: "secret", required: true, min: 8 },
];

const submitted = ref<Answers>();
const onSubmit = (answers: Answers) => {
  submitted.value = answers;
};
const onDecline = () => {
  submitted.value = {};
};
</script>

<template>
  <Question
    label="Report settings"
    description="Reports asks for these settings."
    :questions="questions"
    :submitted="submitted"
    skip-label="Decline"
    :on-submit="onSubmit"
    :on-skip="onDecline"
    :on-cancel="onDecline"
  />
</template>
