<script lang="ts">
export const variants = ["all", "two"] as const;
</script>

<script setup lang="ts">
import { onMounted, shallowRef } from "vue";
import { Facts } from "../../../../src/vue/facts.js";
import { expose } from "../../shared/expose.js";
import { facts as initial, nextFacts } from "../../shared/facts.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const known = (variants as readonly string[]).includes(props.variant);
const columns = props.variant === "two" ? 2 : undefined;
const facts = shallowRef(initial);

onMounted(() =>
  expose({
    kindHost: {
      add: () => {
        facts.value = nextFacts.add(facts.value);
      },
      edit: () => {
        facts.value = nextFacts.edit(facts.value);
      },
    },
  }),
);
</script>

<template>
  <p v-if="!known" data-no-case>No case</p>
  <div v-else class="w-full max-w-[40rem] p-6">
    <Facts id="facts" :items="facts" :columns="columns" />
  </div>
</template>
