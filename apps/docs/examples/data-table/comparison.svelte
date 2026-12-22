<script lang="ts">
  import { DataTable } from "@/components/ui/svelte/data-table/index.js";
  import { planColumns, planRows } from "./data";
</script>

<DataTable caption="Plans" columns={planColumns} rows={planRows} class="w-full" />
