<script setup lang="ts">
import { DataTable } from "@/components/ui/vue/data-table";
import { columns, rows } from "./data";
</script>

<template>
  <DataTable caption="Deployments" :columns="columns" :rows="rows" class="w-full" />
</template>
