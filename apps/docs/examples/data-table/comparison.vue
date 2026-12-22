<script setup lang="ts">
import { DataTable } from "@/components/ui/vue/data-table";
import { planColumns, planRows } from "./data";
</script>

<template>
  <DataTable caption="Plans" :columns="planColumns" :rows="planRows" class="w-full" />
</template>
