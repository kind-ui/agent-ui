import { DataTable } from "@/components/ui/solid/data-table";
import { planColumns, planRows } from "./data";

export default function DataTableComparisonExample() {
  return <DataTable caption="Plans" columns={planColumns} rows={planRows} class="w-full" />;
}
