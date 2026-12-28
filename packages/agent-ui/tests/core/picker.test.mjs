import assert from "node:assert/strict";
import { test } from "node:test";
import { pickerBase, pickerPages, pickerPrimitive } from "@kind-ui/agent-ui/core";
import { definePrimitive } from "@ui-sdk/core";

const items = [
  { value: "a", label: "A", group: "Projects" },
  { value: "x", label: "X", group: "Other" },
  { value: "b", label: "B", group: "Projects" },
  {
    value: "branches",
    label: "Branches",
    group: "Other",
    items: [
      { value: "main", label: "main" },
      { value: "dev", label: "dev" },
    ],
  },
];
const actions = [
  { id: "new", label: "New" },
  { id: "open", label: "Open" },
];
const options = { chosen: "dev", check: true, backLabel: "Back" };

const outline = (page) =>
  page.sections.map(({ label, footer, rows }) => [
    label ?? null,
    footer,
    rows.map((row) => row.option.value),
  ]);

test("the first page keeps groups in first-seen order and puts every action last in one footer", () => {
  const [first] = pickerPages(items, actions, options);
  assert.equal(first.page, undefined);
  assert.deepEqual(outline(first), [
    ["Projects", false, ["i:a", "i:b"]],
    ["Other", false, ["i:x", "i:branches"]],
    [null, true, ["a:new", "a:open"]],
  ]);
  assert.equal(first.sections[1].rows[1].opens, true);
  assert.equal(first.sections[1].rows[1].option.page, "i:branches");
});

test("an item with items becomes a page whose footer is only the way back", () => {
  const pages = pickerPages(items, actions, options);
  assert.equal(pages.length, 2);
  assert.equal(pages[1].page, "i:branches");
  assert.deepEqual(outline(pages[1]), [
    [null, false, ["i:main", "i:dev"]],
    [null, true, ["b:i:branches"]],
  ]);
  assert.equal(pages[1].sections[1].rows[0].kind, "back");
  assert.equal(pages[1].sections[1].rows[0].label, "Back");
});

test("only the chosen leaf is checked while check is on; rows that open pages, actions and back are not", () => {
  const checked = (pages) =>
    pages.flatMap((page) =>
      page.sections.flatMap((section) =>
        section.rows.map((row) => [row.option.value, row.option["aria-checked"]]),
      ),
    );
  assert.deepEqual(checked(pickerPages(items, actions, options)), [
    ["i:a", "false"],
    ["i:b", "false"],
    ["i:x", "false"],
    ["i:branches", undefined],
    ["a:new", undefined],
    ["a:open", undefined],
    ["i:main", "false"],
    ["i:dev", "true"],
    ["b:i:branches", undefined],
  ]);
  const off = checked(pickerPages(items, actions, { ...options, check: false }));
  assert.ok(off.every(([, value]) => value === undefined));
});

test("picker pages describe multi-selection without a translation", () => {
  const [first] = pickerPages(items, actions, { ...options, chosen: ["a", "x"] });
  const [a, b] = first.sections[0].rows;
  assert.equal(a.option["aria-description"], "Selected");
  assert.equal(b.option["aria-description"], "Not selected");
});

test("a multi-value picker summarizes its selection without a translation", () => {
  const primitive = definePrimitive({
    name: "kind-multiple-picker-test",
    ...pickerBase({ kind: "multiple-picker-test", label: "Projects", toItems: () => items }),
  });
  const instance = primitive({ defaultValue: ["a", "x"] });
  const state = instance.get();

  assert.equal(instance.api.triggerState(state).text, "2 selected");
  assert.equal(instance.api.name(state), "Projects, 2 selected");
});

const picker = (options) => {
  const calls = [];
  const record = (name) => (value, details) => calls.push([name, value, details.reason]);
  const instance = pickerPrimitive({
    items,
    actions,
    onValueChange: record("value"),
    onAction: record("action"),
    onOpenChange: record("open"),
    ...options,
  });
  return {
    instance,
    calls,
    run: (key) =>
      instance.api.commandState(instance.get()).props.onAction(key, { event: new Event("click") }),
  };
};

test("setValue chooses a leaf on any page and refuses unknown and disabled ones, leaving the list as it is", () => {
  const { instance, calls } = picker({
    defaultOpen: true,
    items: [...items, { value: "off", label: "Off", disabled: true }],
  });
  assert.equal(instance.api.setValue("main"), true);
  assert.equal(instance.api.setValue("unknown"), false);
  assert.equal(instance.api.setValue("off"), false);
  assert.equal(instance.api.setValue("branches"), false);
  assert.equal(instance.get().value, "main");
  assert.equal(instance.get().open, true);
  assert.deepEqual(calls, [["value", "main", "imperative"]]);
});

test("a disabled picker offers no setValue, run or open", () => {
  const { instance, calls } = picker({ disabled: true });
  assert.equal(instance.api.setValue, undefined);
  assert.equal(instance.api.run, undefined);
  assert.equal(instance.api.open, undefined);
  assert.deepEqual(calls, []);
});

test("a choice or action the owner refuses keeps the list open; an accepted one closes it", () => {
  const refused = picker({
    defaultOpen: true,
    onValueChange: (_, details) => details.cancel(),
    onAction: (_, details) => details.cancel(),
  });
  refused.run("i:a");
  refused.run("a:new");
  assert.equal(refused.instance.get().open, true);
  assert.equal(refused.instance.get().value, null);

  const accepted = picker({ defaultOpen: true });
  accepted.run("i:a");
  assert.deepEqual(accepted.calls, [
    ["value", "a", "item-press"],
    ["open", false, "item-press"],
  ]);
});

test("run is offered only with onAction, and an agent's run leaves the list open", () => {
  assert.equal(picker({ onAction: undefined }).instance.api.run, undefined);
  const { instance, calls } = picker({ defaultOpen: true });
  assert.equal(instance.api.run("new"), true);
  assert.equal(instance.api.run("missing"), false);
  assert.deepEqual(calls, [["action", "new", "imperative"]]);
  assert.equal(instance.get().open, true);
});

test("an item's checked shows its toggle whatever is chosen, and its shortcut becomes aria-keyshortcuts once known", () => {
  const rows = [
    { value: "wrap", label: "Word wrap", checked: true, shortcut: "alt+z" },
    { value: "minimap", label: "Minimap", checked: false },
    { value: "plain", label: "Plain" },
  ];
  const [first] = pickerPages(rows, [{ id: "new", label: "New", shortcut: "mod+n" }], {
    chosen: null,
    check: false,
    backLabel: "Back",
    keyshortcuts: (keys) => `<${keys}>`,
  });
  const [items, footer] = first.sections;
  assert.deepEqual(
    items.rows.map((row) => [row.option["aria-checked"], row.option["aria-keyshortcuts"], row.checked]),
    [
      ["true", "<alt+z>", true],
      ["false", undefined, false],
      [undefined, undefined, undefined],
    ],
  );
  assert.equal(footer.rows[0].option["aria-keyshortcuts"], "<mod+n>");
  assert.equal(footer.rows[0].shortcut, "mod+n");
  const [later] = pickerPages(rows, [], { chosen: null, check: false, backLabel: "Back" });
  assert.equal(later.sections[0].rows[0].option["aria-keyshortcuts"], undefined);
});

test("a checked item's row shows the check, and no shortcut text before a row binds, as a server renders it", () => {
  const { instance } = picker({
    items: [{ value: "wrap", label: "Wrap", checked: true, shortcut: "alt+z" }],
  });
  const row = instance.api.itemState(instance.get(), "i:wrap");
  assert.equal(row.chosen, true);
  assert.equal(row.shortcut, "");
  assert.equal(row.row.option["aria-keyshortcuts"], undefined);
});

test("closeOnSelect keeps the list open, for the whole picker or one row, which wins", () => {
  const open = picker({
    defaultOpen: true,
    closeOnSelect: false,
    items: [
      { value: "a", label: "A" },
      { value: "b", label: "B", closeOnSelect: true },
    ],
  });
  open.run("i:a");
  assert.equal(open.instance.get().open, true);
  open.run("a:new");
  assert.equal(open.instance.get().open, true);
  open.run("i:b");
  assert.equal(open.instance.get().open, false);

  const rows = picker({
    defaultOpen: true,
    items: [{ value: "wrap", label: "Wrap", checked: false, closeOnSelect: false }],
    actions: [{ id: "keep", label: "Keep", closeOnSelect: false }],
  });
  rows.run("i:wrap");
  rows.run("a:keep");
  assert.equal(rows.instance.get().open, true);
});

test("with onSelect a row runs a command: nothing is chosen or checked, and setValue isn't offered", () => {
  const { instance, calls, run } = picker({
    defaultOpen: true,
    defaultValue: "a",
    onSelect: (value, details) => calls.push(["select", value, details.reason]),
  });
  assert.equal(instance.api.setValue, undefined);
  assert.equal(instance.api.itemState(instance.get(), "i:a").chosen, false);
  assert.equal(
    instance.api.commandState(instance.get()).pages[0].sections[0].rows[0].option["aria-checked"],
    undefined,
  );
  run("i:b");
  assert.equal(instance.api.select("x"), true);
  assert.deepEqual(calls, [
    ["select", "b", "item-press"],
    ["open", false, "item-press"],
    ["select", "x", "imperative"],
  ]);
  assert.equal(instance.get().value, "a");
});

test("host-driven search reports the query, keeps the host's order and says when results load", () => {
  const queries = [];
  const { instance } = picker({
    filter: false,
    status: "loading",
    onQueryChange: (query, details) => queries.push([query, details.reason]),
  });
  const command = instance.api.commandState(instance.get());
  assert.equal(command.props.filter, false);
  assert.equal(command.props.status, "loading");
  assert.equal(instance.api.search("deploy"), true);
  assert.deepEqual(queries, [["deploy", "imperative"]]);
  assert.equal(instance.get().query, "deploy");
});

test("emptyItems show while the search is empty", () => {
  const { instance } = picker({ emptyItems: [{ value: "recent", label: "Recent", group: "Recent" }] });
  const values = () =>
    instance.api
      .commandState(instance.get())
      .pages[0].sections.flatMap((section) => section.rows.map((row) => row.option.value));
  assert.deepEqual(values(), ["i:recent", "a:new", "a:open"]);
  instance.api.search("a");
  assert.ok(values().includes("i:a"));
  assert.ok(!values().includes("i:recent"));
});

test("a flat list over 100 rows loads its virtual rows on first need, then renders only the rows near view; a paged one doesn't", async () => {
  const many = Array.from({ length: 150 }, (_, i) => ({
    value: `c${i}`,
    label: `Command ${i}`,
    group: "All",
  }));
  const flat = picker({ items: many, actions: [] }).instance;
  // Picker loads its virtual rows as its list first grows long, so a short list never bundles them.
  assert.equal(flat.api.commandState(flat.get()).virtual, undefined);
  for (let tries = 0; tries < 100 && !flat.api.commandState(flat.get()).virtual; tries++)
    await new Promise((resolve) => setTimeout(resolve, 5));
  const virtual = flat.api.commandState(flat.get()).virtual;
  assert.ok(virtual);
  assert.equal(virtual.props.items[0].items.length, 150);
  const shown = flat.api.virtualState(flat.get());
  assert.ok(shown.size > 0);
  assert.ok(shown.sections[0].rows.length < 150);

  const paged = picker({ items: [{ value: "all", label: "All", items: many }], actions: [] }).instance;
  assert.equal(paged.api.commandState(paged.get()).virtual, undefined);
});

test("a dialog picker opens as one, read as it mounts", () => {
  assert.equal(picker({ popup: "dialog" }).instance.get().dialog, true);
  assert.equal(picker({}).instance.get().dialog, false);
});
