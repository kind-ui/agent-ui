import { DataTable } from "../components/ui/solid/data-table.js";

export default function DataTableItem() {
  return (
    <DataTable
      caption="Runs"
      columns={[
        { key: "name", label: "Name" },
        { key: "tests", label: "Tests", type: "number" },
      ]}
      rows={[{ name: "unit", tests: 128 }]}
    />
  );
}
