<script setup lang="ts">
import { ref } from "vue";
import { ApprovalMode } from "@/components/ui/vue/approval-mode";

const value = ref("ask");
</script>

<template>
  <ApprovalMode v-model:value="value" learn-more-href="#agent" />
</template>
