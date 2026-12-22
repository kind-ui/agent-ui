import { DataTable } from "@/components/ui/data-table";
import { columns, rows } from "./data";

export default function DataTableExample() {
  return <DataTable caption="Deployments" columns={columns} rows={rows} className="w-full" />;
}
