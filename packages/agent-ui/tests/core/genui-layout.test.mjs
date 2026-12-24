import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { basicCatalog } from "@kind-ui/agent-ui/genui";
import { surfacePrimitive } from "@kind-ui/agent-ui/genui/surface";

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

test("a surface that marks no primary button gets at most one, and never one that turns down or only shows an icon", () => {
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
