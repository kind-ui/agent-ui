<script lang="ts">
export const variants = ["all", "stack", "reduced"] as const;
</script>

<script setup lang="ts">
import { onMounted } from "vue";
import { createToaster, Toaster } from "../../../../src/vue/toaster.js";
import { TOASTS, toasterHost } from "../../shared/toaster.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const queue = createToaster();
const { show, stack } = toasterHost(queue);
const motion = props.variant === "reduced" ? "reduced" : "auto";

onMounted(() => {
  if (props.variant === "stack") stack();
});
</script>

<template>
  <div class="flex gap-2 p-6">
    <button v-for="[name, label] in TOASTS" :id="name" :key="name" type="button" @click="show[name]()">
      {{ label }}
    </button>
    <Toaster :toaster="queue" :motion="motion" />
  </div>
</template>
