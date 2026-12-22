import { DataTable } from "@/components/ui/solid/data-table";
import { columns, rows } from "./data";

export default function DataTableExample() {
  return <DataTable caption="Deployments" columns={columns} rows={rows} class="w-full" />;
}
