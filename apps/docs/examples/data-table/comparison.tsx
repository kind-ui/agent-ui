import { DataTable } from "@/components/ui/data-table";
import { planColumns, planRows } from "./data";

export default function DataTableComparisonExample() {
  return <DataTable caption="Plans" columns={planColumns} rows={planRows} className="w-full" />;
}
