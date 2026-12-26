import assert from "node:assert/strict";
import { test } from "node:test";
import { dataTablePrimitive } from "@kind-ui/agent-ui/experimental/genui/data-table";

const columns = [
  { key: "name", label: "Name" },
  { key: "tests", label: "Tests", type: "number" },
  { key: "ran", label: "Ran", type: "date" },
];
const rows = [
  { name: "unit", tests: 128, ran: "2026-12-18T09:41" },
  { name: "browser", tests: null, ran: "2026-12-02" },
  { name: "types", tests: 9 },
  { name: "lint", tests: 9 },
];
const names = (table) => table.get().rows.map((row) => row.cells[0].text);

test("server rendering a large table only draws its first window, in sorted order", () => {
  const table = dataTablePrimitive({
    columns,
    rows: Array.from({ length: 1000 }, (_, index) => ({ name: `Run ${index}`, tests: index })),
    defaultSort: { key: "tests", direction: "descending" },
  });
  const { rows: rendered } = dataTablePrimitive.slots.body.state(table.get(), table.part("body"));
  assert.ok(rendered.length < 100, `server rendered ${rendered.length} table rows`);
  assert.equal(rendered[0].cells[0].text, "Run 999");
  assert.equal(
    dataTablePrimitive.slots.table.attrs(table.get(), table.part("table"))["aria-rowcount"],
    "1001",
  );
});

test("a press sorts ascending, then descending, then back; empty values sort last and ties keep their order", () => {
  const table = dataTablePrimitive({ columns, rows, locale: "en" });
  table.api.toggleSort("tests");
  assert.deepEqual(names(table), ["types", "lint", "unit", "browser"]);
  table.api.toggleSort("tests");
  assert.deepEqual(names(table), ["unit", "types", "lint", "browser"]);
  table.api.toggleSort("tests");
  assert.equal(table.get().sort, null);
  assert.deepEqual(names(table), ["unit", "browser", "types", "lint"]);
});

test("an invalid locale reads as English, and an invalid format keeps the locale", () => {
  const table = dataTablePrimitive({
    columns: [{ key: "n", label: "N", type: "number", format: { style: "currency" } }],
    rows: [{ n: 1234.5 }, { n: 2 }],
    locale: "de",
    defaultSort: { key: "n", direction: "ascending" },
  });
  assert.deepEqual(names(table), ["2", "1.234,5"]);
  const english = dataTablePrimitive({
    columns,
    rows,
    locale: "en_US",
    defaultSort: { key: "name", direction: "ascending" },
  });
  assert.deepEqual(names(english), ["browser", "lint", "types", "unit"]);
});

test("a date-time without an offset reads as UTC, and its `datetime` says so", () => {
  const table = dataTablePrimitive({ columns, rows, locale: "en", timeZone: "UTC" });
  const [unit, browser] = table.get().rows;
  assert.deepEqual(unit.cells[2], {
    key: "ran",
    type: "date",
    align: "start",
    text: "Dec 18, 2026, 9:41 AM",
    datetime: "2026-12-18T09:41Z",
  });
  assert.equal(browser.cells[2].datetime, "2026-12-02");
});

test("rows whose values didn't change keep their cells, even parsed again as new objects", () => {
  const table = dataTablePrimitive({ columns, rows, locale: "en" });
  const before = table.get().rows;
  table.setOptions({
    columns,
    rows: [...rows.map((row) => ({ ...row })), { name: "e2e", tests: 3 }],
    locale: "en",
  });
  const after = table.get().rows;
  assert.equal(after.length, 5);
  for (const [index, row] of before.entries()) assert.equal(after[index], row);
});

test("an owner's sort passed again as an equal object changes nothing", () => {
  const sort = () => ({ key: "tests", direction: "descending" });
  const table = dataTablePrimitive({ columns, rows, sort: sort(), locale: "en" });
  const kept = table.get().sort;
  let changes = 0;
  table.subscribe(() => changes++);
  table.setOptions({ columns, rows, sort: sort(), locale: "en" });
  assert.equal(changes, 0);
  assert.equal(table.get().sort, kept);
  table.setOptions({ columns, rows, sort: { key: "name", direction: "ascending" }, locale: "en" });
  assert.deepEqual(names(table), ["browser", "lint", "types", "unit"]);
});

test("sortBy takes a column that hasn't arrived yet, and refuses a direction it doesn't know", () => {
  const table = dataTablePrimitive({ columns: columns.slice(0, 2), rows, locale: "en" });
  assert.equal(table.api.sortBy("tests", "sideways"), false);
  assert.equal(table.get().sort, null);
  assert.equal(table.api.sortBy("ran", "descending"), true);
  assert.deepEqual(table.get().sortedBy, {});
  table.setOptions({ columns, rows, locale: "en" });
  assert.deepEqual(table.get().sortedBy, { ran: "descending" });
  assert.deepEqual(names(table), ["unit", "browser", "types", "lint"]);
});

test("a row's values are its own keys, not its prototype's", () => {
  const table = dataTablePrimitive({ columns: [{ key: "constructor", label: "C" }], rows: [{}] });
  assert.equal(table.get().rows[0].cells[0].text, "");
});

test("a link column links only absolute http, https and mailto URLs", () => {
  const table = dataTablePrimitive({
    columns: [{ key: "url", label: "URL", type: "link" }],
    rows: [
      { url: "Example Inc" },
      { url: "www.example.com" },
      { url: { text: "Docs", href: "docs/page" } },
      { url: "javascript:alert(1)" },
      { url: "https://example.com/a" },
      { url: { text: "Mail", href: "mailto:a@example.com" } },
    ],
  });
  assert.deepEqual(
    table.get().rows.map((row) => row.cells[0].href),
    [undefined, undefined, undefined, undefined, "https://example.com/a", "mailto:a@example.com"],
  );
});

test("a number column formats numbers sent as strings, and shows other words as they are", () => {
  const table = dataTablePrimitive({
    columns: [{ key: "n", label: "N", type: "number", format: { style: "currency", currency: "USD" } }],
    rows: [{ n: "300" }, { n: 5 }, { n: "$1,200" }, { n: "" }],
    locale: "en",
    defaultSort: { key: "n", direction: "descending" },
  });
  assert.deepEqual(names(table), ["$300.00", "$5.00", "$1,200", ""]);
});

test("sortBy with the sort the table already has changes nothing", () => {
  const changes = [];
  const table = dataTablePrimitive({ columns, rows, onSortChange: (sort) => changes.push(sort) });
  assert.equal(table.api.sortBy("tests"), true);
  assert.equal(table.api.sortBy("tests", "ascending"), false);
  assert.equal(changes.length, 1);
});

test("renaming a column keeps every row, and a changed row keeps the cells whose values held", () => {
  const table = dataTablePrimitive({ columns, rows, locale: "en" });
  const [first] = table.get().rows;
  table.setOptions({ columns: [{ ...columns[0], label: "Suite" }, ...columns.slice(1)], rows, locale: "en" });
  assert.equal(table.get().rows[0], first);
  table.setOptions({ columns, rows: [{ ...rows[0], tests: 129 }, ...rows.slice(1)], locale: "en" });
  const [changed] = table.get().rows;
  assert.notEqual(changed, first);
  assert.equal(changed.cells[0], first.cells[0]);
  assert.equal(changed.cells[1].text, "129");
});
