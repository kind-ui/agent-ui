import assert from "node:assert/strict";
import { test } from "node:test";
import { threadListPrimitive, threadListRowAttrs, threadListRows } from "@kind-ui/agent-ui/core";

const thread = (id, extra = {}) => ({ id, title: id, updatedAt: "2026-11-18T10:00:00Z", ...extra });
const threads = [
  thread("a", { group: "Work" }),
  thread("b", { group: "Work" }),
  thread("c", { group: "Home" }),
];
const base = { threads, now: "2026-11-18", collapsibleGroups: true };
const rowKeys = (list) => list.get().rows.map((row) => row.key);
const part = (list, slot, value) =>
  threadListPrimitive.slots[slot].attrs(list.get(), list.part(slot, { value }));

test("a collapsed group keeps only its heading", () => {
  assert.deepEqual(
    threadListRows(threads, { now: "2026-11-18", collapsible: true, collapsedGroups: ["group:Work"] }).map(
      (row) => row.key,
    ),
    ["heading:group:Work", "heading:group:Home", "c"],
  );
});

test("uncollapsed lists keep headings without a collapsed flag", () => {
  const [heading] = threadListRows(threads, { now: "2026-11-18" });
  assert.equal(heading.collapsed, undefined);
});

test("uncontrolled: toggling a group reports it and hides its rows", () => {
  const changes = [];
  const list = threadListPrimitive({
    ...base,
    onCollapsedGroupsChange: (groups, details) =>
      void changes.push([groups, details.group, details.collapsed]),
  });
  assert.equal(list.api.toggleGroup("group:Work"), true);
  assert.deepEqual(changes, [[["group:Work"], "group:Work", true]]);
  assert.deepEqual(list.get().collapsedGroups, ["group:Work"]);
  assert.deepEqual(rowKeys(list), ["heading:group:Work", "heading:group:Home", "c"]);
  list.api.toggleGroup("group:Work");
  assert.deepEqual(rowKeys(list), ["heading:group:Work", "a", "b", "heading:group:Home", "c"]);
  list.destroy();
});

test("defaultCollapsedGroups starts groups folded", () => {
  const list = threadListPrimitive({ ...base, defaultCollapsedGroups: ["group:Home"] });
  assert.deepEqual(rowKeys(list), ["heading:group:Work", "a", "b", "heading:group:Home"]);
  list.destroy();
});

test("controlled: a toggle asks, and only new options fold the group", () => {
  const asked = [];
  const options = {
    ...base,
    collapsedGroups: [],
    onCollapsedGroupsChange: (groups) => void asked.push(groups),
  };
  const list = threadListPrimitive(options);
  list.api.toggleGroup("group:Work");
  assert.deepEqual(asked, [["group:Work"]]);
  assert.ok(rowKeys(list).includes("a"));
  list.setOptions({ ...options, collapsedGroups: ["group:Work"] });
  assert.ok(!rowKeys(list).includes("a"));
  list.destroy();
});

test("without collapsibleGroups there is nothing to toggle", () => {
  const list = threadListPrimitive({ threads, now: "2026-11-18" });
  assert.equal(list.api.toggleGroup, undefined);
  list.destroy();
});

test("the toggle is a disclosure naming its rows, and takes the heading's grid cell", () => {
  const list = threadListPrimitive(base);
  const open = part(list, "group-toggle", "heading:group:Work");
  assert.equal(open["aria-expanded"], "true");
  assert.equal(open.type, "button");
  const ids = open["aria-controls"].split(" ");
  assert.equal(ids.length, 2);
  assert.equal(ids[0], part(list, "row", "a").id);
  assert.equal(ids[1], part(list, "row", "b").id);

  list.api.toggleGroup("group:Work");
  const closed = part(list, "group-toggle", "heading:group:Work");
  assert.equal(closed["aria-expanded"], "false");
  assert.equal(closed["aria-controls"], undefined);
  assert.equal(closed["data-collapsed"], "");
  // Rows of a folded group leave the grid, so arrow keys go from heading to heading.
  assert.deepEqual(
    list.get().rows.map((row) => row.type),
    ["heading", "heading", "thread"],
  );
  list.destroy();
});

test("row actions join the menu and report the thread", () => {
  const ran = [];
  const list = threadListPrimitive({
    threads,
    now: "2026-11-18",
    onArchive: () => {},
    rowActions: [{ id: "copy-id", label: "Copy ID" }],
    onRowAction: (id, threadId, details) => void ran.push([id, threadId, details.reason, details.source]),
  });
  const { actions } = list.api.menuContentState({ ...list.get(), menuFor: "a" });
  assert.deepEqual(
    actions.map((action) => action.value),
    ["action:copy-id", "archive"],
  );
  assert.equal(list.api.rowAction("b", "copy-id"), true);
  assert.equal(list.api.rowAction("b", "missing"), false);
  assert.equal(list.api.rowAction("nobody", "copy-id"), false);
  assert.deepEqual(ran, [["copy-id", "b", "imperative", "programmatic"]]);
  list.destroy();
});

test("the archived view keeps host groups and offers Unarchive and Delete in a menu", () => {
  const archived = [
    thread("x", { archived: true, group: "Work" }),
    thread("y", { archived: true }),
    thread("z", { archived: true, group: "Work", updatedAt: "2026-11-18T11:00:00Z" }),
  ];
  assert.deepEqual(
    threadListRows(archived, { now: "2026-11-18", view: "archived" }).map((row) => row.key),
    ["heading:group:Work", "z", "x", "heading:archived", "y"],
  );
  const list = threadListPrimitive({
    threads: archived,
    now: "2026-11-18",
    view: "archived",
    onUnarchive: () => {},
    onDelete: () => {},
  });
  assert.deepEqual(
    list.api
      .menuContentState({ ...list.get(), menuFor: "x" })
      .actions.map((action) => [action.value, !!action.destructive]),
    [
      ["unarchive", false],
      ["delete", true],
    ],
  );
  list.destroy();
});

test("threadListRowAttrs writes a row's data attributes", () => {
  assert.deepEqual(threadListRowAttrs({ current: true, unread: false, group: "group:Work" }), {
    "data-current": "",
    "data-unread": undefined,
    "data-tall": undefined,
    "data-menu-open": undefined,
    "data-renaming": undefined,
    "data-sortable": undefined,
    "data-grabbed": undefined,
    "data-dragging": undefined,
    "data-group": "group:Work",
  });
});
