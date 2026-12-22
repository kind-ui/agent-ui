<script lang="ts">
  import { DataTable } from "@/components/ui/svelte/data-table/index.js";
  import { columns, rows } from "./data";
</script>

<DataTable caption="Deployments" columns={columns} rows={rows} class="w-full" />
