import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { basicCatalog } from "@kind-ui/agent-ui/experimental/genui";
import { surfacePrimitive } from "@kind-ui/agent-ui/experimental/genui/surface";

const examples = new URL("../fixtures/a2ui/catalogs/basic/v1/examples/", import.meta.url);
const example = (name) => JSON.parse(readFileSync(new URL(`${name}.json`, examples), "utf8")).messages;

/** Each node's layout attributes, by its component's id (an array when a template repeats it). */
function layoutOf(options) {
  const { runtime, layout } = surfacePrimitive(options).get();
  const byId = {};
  for (const [key, { attrs }] of Object.entries(layout)) {
    const id = runtime.tree.node(key).componentId;
    byId[id] = Object.hasOwn(byId, id) ? [byId[id], attrs].flat() : attrs;
  }
  return byId;
}
const surface = (components, dataModel, options) =>
  layoutOf({
    ...options,
    data: {
      messages: [
        {
          version: "1.0",
          createSurface: {
            surfaceId: "s",
            catalogId: basicCatalog.id,
            components,
            ...(dataModel && { dataModel }),
          },
        },
      ],
    },
  });
const text = (id, more) => ({ id, component: "Text", text: id, ...more });
const button = (id, more) => [
  text(`${id}_label`),
  { id, component: "Button", child: `${id}_label`, action: { event: { name: id } }, ...more },
];
const card = (...components) => [{ id: "root", component: "Card", child: "column" }, ...components];

test("the basic examples that mark no primary button get at most one", () => {
  const promoted = {};
  for (const file of readdirSync(examples).sort()) {
    const name = file.slice(0, -".json".length);
    const { runtime, nodes, layout } = surfacePrimitive({ data: { messages: example(name) } }).get();
    const primaries = Object.values(nodes).filter(
      ({ type, key }) => type === "Button" && layout[key].attrs["data-kind-button"] === "primary",
    );
    assert.ok(primaries.length <= 1, name);
    for (const { key, data } of primaries)
      if (data.variant !== "primary") promoted[name] = runtime.tree.node(key).componentId;
  }
  assert.deepEqual(promoted, {
    "account-balance": "transfer_btn",
    "advanced-form-validator": "submit_btn",
    "calendar-day": "add_btn",
    "coffee-order": "purchase_btn",
    "contact-card": "call_btn",
    "email-compose": "send_btn",
    "event-detail": "accept_btn",
    "login-form": "login_btn",
    "notification-permission": "yes_btn",
    "software-purchase": "confirm_btn",
  });
});

test("the promotion waits for the end of the stream, and yields to a primary the agent marks", () => {
  const components = (variant) =>
    card(
      { id: "column", component: "Column", children: ["first", "second"] },
      { id: "first", component: "Row", children: ["edit"] },
      { id: "second", component: "Row", children: ["save", "later"] },
      ...button("edit", variant && { variant }),
      ...button("save"),
      ...button("later"),
    );
  const kindOf = (id, ...args) => surface(...args)[id]["data-kind-button"];
  assert.equal(kindOf("save", components(), undefined, { streaming: true }), "secondary");
  assert.equal(kindOf("save", components()), "primary");
  assert.equal(kindOf("edit", components()), "secondary");
  assert.equal(kindOf("save", components("primary")), "secondary");
});

test("a template's repeated buttons take no promotion", () => {
  const { buy } = surface(
    card(
      { id: "column", component: "Column", children: { componentId: "row", path: "/items" } },
      { id: "row", component: "Row", children: ["buy"] },
      ...button("buy"),
    ),
    { items: [{}, {}] },
  );
  assert.deepEqual(
    buy.map((attrs) => attrs["data-kind-button"]),
    ["secondary", "secondary"],
  );
});

test("a lone button in a line of text is a link in the text's size, and two are small pills", () => {
  const row = (...children) => ({ id: "root", component: "Row", children });
  const caption = text("ask", { variant: "caption" });
  const alone = surface([row("ask", "sign_up"), caption, ...button("sign_up")]);
  assert.deepEqual(alone.sign_up, { "data-kind-button": "link", "data-kind-size": "sm" });
  assert.equal(alone.root["data-flow"], "text");
  const pair = surface([row("ask", "yes", "no"), caption, ...button("yes"), ...button("no")]);
  assert.deepEqual(pair.yes, { "data-kind-size": "sm", "data-kind-button": "secondary" });
  assert.equal(pair.root["data-flow"], "actions");
});

test("a gap depends only on the two blocks it separates, so a field that arrives later moves nothing above it", () => {
  const components = [
    { id: "root", component: "Row", children: ["column"] },
    { id: "column", component: "Column", children: ["title", "detail", "icon", "name", "send"] },
    text("title"),
    text("detail"),
    { id: "icon", component: "Icon", name: "info" },
  ];
  const gaps = (layout) => ["title", "detail", "icon"].map((id) => layout[id]["data-gap"]);
  const before = surface(components);
  const after = surface([
    ...components,
    { id: "name", component: "TextField", label: "Name" },
    ...button("send"),
  ]);
  assert.deepEqual(gaps(before), [undefined, "1", "3"]);
  assert.deepEqual(gaps(after), gaps(before));
  assert.equal(after.name["data-gap"], "4");
  assert.deepEqual(after.send, { "data-gap": "4", "data-kind-size": "lg", "data-kind-button": "primary" });
});

test("rows whose cells carry the same weights share one grid", () => {
  const { runtime, layout } = surfacePrimitive({ data: { messages: example("financial-data-grid") } }).get();
  const columns = Object.entries(layout).filter(([, { columns }]) => columns);
  assert.deepEqual(
    columns.map(([key, { columns }]) => [runtime.tree.node(key).componentId, columns]),
    [
      [
        "main_column",
        "minmax(min-content, 2fr) minmax(min-content, 1fr) minmax(min-content, 1fr) minmax(min-content, 1.5fr)",
      ],
    ],
  );
});

test("an update that moves nothing keeps every node's layout", () => {
  const messages = example("track-list");
  const instance = surfacePrimitive({ data: { messages } });
  const before = instance.get().layout;
  const { surfaceId } = messages[0].createSurface;
  instance.setOptions({
    data: {
      messages: [...messages, { version: "1.0", updateDataModel: { surfaceId, path: "/note", value: "x" } }],
    },
  });
  assert.equal(instance.get().layout, before);
});

test("deeply nested Columns over a weighted Row lay out in linear time", () => {
  const depth = 40;
  const columns = Array.from({ length: depth }, (_, index) => ({
    id: index === 0 ? "root" : `c${index}`,
    component: "Column",
    children: [index === depth - 1 ? "row" : `c${index + 1}`],
  }));
  const started = performance.now();
  const layout = surface([
    ...columns,
    { id: "row", component: "Row", children: ["a", "b"] },
    text("a", { weight: 1 }),
    text("b", { weight: 1 }),
  ]);
  assert.equal(layout.root["data-flow"], "grid");
  assert.ok(performance.now() - started < 5000);
});

test("a form's fields may sit in a Row above its submit, and an icon alone is never the submit", () => {
  const fields = [
    { id: "names", component: "Row", children: ["first", "last"] },
    { id: "first", component: "TextField", label: "First" },
    { id: "last", component: "TextField", label: "Last" },
  ];
  const column = { id: "column", component: "Column", children: ["names", "go"] };
  const words = surface(card(column, ...fields, ...button("go")));
  assert.deepEqual(words.go, { "data-gap": "4", "data-kind-size": "lg", "data-kind-button": "primary" });
  const icon = surface(
    card(
      column,
      ...fields,
      { id: "arrow", component: "Icon", name: "send" },
      ...button("go", { child: "arrow" }),
    ),
  );
  assert.deepEqual(icon.go, { "data-gap": "4", "data-kind-button": "secondary" });
});

test("a mark beside words, or one on each side of a column, keeps to one line, more wrap, and a horizontal List is no grid", () => {
  const box = (id) => ({ id, component: "CheckBox", label: id });
  const row = (...children) => ({ id: "root", component: "Row", children });
  assert.equal(surface([row("a", "words"), box("a"), text("words")]).root["data-flow"], "lead");
  assert.equal(surface([row("a", "b", "c"), box("a"), box("b"), box("c")]).root["data-flow"], "center");
  const column = { id: "words", component: "Column", children: ["t"] };
  assert.equal(
    surface([row("a", "words", "b"), box("a"), box("b"), column, text("t")]).root["data-flow"],
    "lead",
  );
  const list = surface([
    { id: "root", component: "List", direction: "horizontal", children: ["pair"] },
    { id: "pair", component: "Row", children: ["a", "b"] },
    text("a", { weight: 1 }),
    text("b", { weight: 1 }),
  ]);
  assert.equal(list.root["data-flow"], undefined);
});

test("the first of two buttons beside text is a small pill before the second arrives", () => {
  const row = { id: "root", component: "Row", children: ["ask", "undo", "details"] };
  const first = surface([row, text("ask"), ...button("undo")], undefined, { streaming: true });
  const both = surface([row, text("ask"), ...button("undo"), ...button("details")]);
  assert.deepEqual(first.undo, { "data-kind-size": "sm", "data-kind-button": "secondary" });
  assert.deepEqual(both.undo, first.undo);
  // One that never arrives isn't waited for once the stream ends.
  assert.equal(surface([row, text("ask"), ...button("undo")]).undo["data-kind-button"], "link");
});

test("only a pill with something before it ends a spread row, and a column its photo opens spans the card", () => {
  const row = surface([
    { id: "root", component: "Row", justify: "spaceBetween", children: ["less", "count", "more"] },
    ...button("less"),
    text("count"),
    ...button("more"),
  ]);
  assert.equal(row.less["data-end"], undefined);
  const photo = surface(
    card(
      { id: "column", component: "Column", align: "center", children: ["inner"] },
      { id: "inner", component: "Column", children: ["photo", "words"] },
      { id: "photo", component: "Image", url: "https://example.com/a.jpg" },
      text("words"),
    ),
  );
  assert.equal(photo.photo["data-bleed"], "");
  assert.equal(photo.inner["data-bleed"], "");
});
