<script lang="ts">
  import { DataTable } from "../components/ui/svelte/data-table/index.js";
</script>

<DataTable
  caption="Runs"
  columns={[
    { key: "name", label: "Name" },
    { key: "tests", label: "Tests", type: "number" },
  ]}
  rows={[{ name: "unit", tests: 128 }]}
/>
