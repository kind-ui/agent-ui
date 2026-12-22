import { h } from "vue";
import { DataTable } from "../components/ui/vue/data-table.js";

export default () =>
  h(DataTable, {
    caption: "Runs",
    columns: [
      { key: "name", label: "Name" },
      { key: "tests", label: "Tests", type: "number" },
    ],
    rows: [{ name: "unit", tests: 128 }],
  });
