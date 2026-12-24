import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { basicCatalog } from "@kind-ui/agent-ui/experimental/genui";
import { surfacePrimitive } from "@kind-ui/agent-ui/experimental/genui/surface";

const example = (name) =>
  JSON.parse(
    readFileSync(
      new URL(`../fixtures/a2ui/catalogs/basic/v1/examples/${name}.json`, import.meta.url),
      "utf8",
    ),
  ).messages;
const create = (components, dataModel) => ({
  version: "1.0",
  createSurface: { surfaceId: "s", catalogId: basicCatalog.id, components, ...(dataModel && { dataModel }) },
});
const update = (components) => ({ version: "1.0", updateComponents: { surfaceId: "s", components } });
const data = (path, value) => ({ version: "1.0", updateDataModel: { surfaceId: "s", path, value } });
const rows = (count) => ({
  surfaceId: "s",
  messages: [
    create(
      [
        { id: "root", component: "Column", children: { componentId: "row", path: "/items" } },
        { id: "row", component: "Text", text: { "@path": "name" } },
      ],
      { items: Array.from({ length: count }, (_, i) => ({ name: `Item ${i}` })) },
    ),
  ],
});

test("every basic example resolves to views with no block left unread", () => {
  for (const name of ["login-form", "coffee-order", "financial-data-grid", "modal", "track-list"]) {
    const surface = surfacePrimitive({ data: { messages: example(name) } });
    const { root, nodes } = surface.get();
    assert.ok(root, name);
    for (const view of Object.values(nodes)) assert.equal(view.error, undefined, `${name}: ${view.type}`);
  }
});

test("an update to one bound value replaces only the view that reads it", () => {
  for (const count of [10, 500]) {
    const payload = rows(count);
    const surface = surfacePrimitive({ data: payload });
    const before = surface.get().nodes;
    surface.setOptions({
      data: { ...payload, messages: [...payload.messages, data("/items/3/name", "Changed")] },
    });
    const after = surface.get().nodes;
    const changed = Object.keys(after).filter((key) => after[key] !== before[key]);
    assert.equal(changed.length, 1, `${count} rows`);
    assert.equal(after[changed[0]].data.text, "Changed");
  }
});

test("nothing renders until root arrives, and a child not yet defined takes no place", () => {
  const surface = surfacePrimitive({
    data: { messages: [{ version: "1.0", createSurface: { surfaceId: "s", catalogId: basicCatalog.id } }] },
  });
  assert.equal(surface.get().root, undefined);
  const messages = [
    { version: "1.0", createSurface: { surfaceId: "s", catalogId: basicCatalog.id } },
    update([
      { id: "root", component: "Column", children: ["a", "b"] },
      { id: "a", component: "Text", text: "A" },
    ]),
  ];
  surface.setOptions({ data: { messages } });
  const { root, nodes } = surface.get();
  assert.equal(root.type, "Column");
  assert.deepEqual(
    nodes[root.key].data.children.map((child) => child.type),
    ["Text"],
  );
  const textKey = nodes[root.key].data.children[0].key;
  const text = nodes[textKey];
  surface.setOptions({ data: { messages: [...messages, update([{ id: "b", component: "Divider" }])] } });
  const next = surface.get().nodes;
  assert.equal(next[textKey], text, "the Text before it keeps its view");
  assert.deepEqual(
    next[root.key].data.children.map((child) => child.type),
    ["Text", "Divider"],
  );
});

test("a person's change writes the bound data, and the field's checks follow it", () => {
  const surface = surfacePrimitive({
    data: {
      messages: [
        create(
          [
            { id: "root", component: "Column", children: ["email", "send"] },
            {
              id: "email",
              component: "TextField",
              label: "Email",
              value: { "@path": "/email" },
              "@checks": [
                {
                  condition: { "@call": "email", args: { value: { "@path": "/email" } } },
                  message: "Enter an email",
                },
              ],
            },
            { id: "label", component: "Text", text: "Send" },
            {
              id: "send",
              component: "Button",
              child: "label",
              action: { event: { name: "send", context: { email: { "@path": "/email" } } } },
            },
          ],
          { email: "" },
        ),
      ],
    },
  });
  const keyOf = (type) => Object.values(surface.get().nodes).find((view) => view.type === type).key;
  surface.api.change(keyOf("TextField"), "not an email");
  const field = surface.get().nodes[keyOf("TextField")].data;
  assert.equal(field.value, "not an email");
  assert.equal(field.valid, false);
  assert.deepEqual(field.errors, ["Enter an email"]);
  assert.deepEqual(surface.get().touched, [keyOf("TextField")]);
  surface.api.change(keyOf("TextField"), "ada@example.com");
  assert.equal(surface.get().nodes[keyOf("TextField")].data.valid, true);
});

test("a press sends the event once and waits for the host, and read-only lets nothing send", async () => {
  const sent = [];
  let settle;
  const messages = [
    create([
      {
        id: "root",
        component: "Button",
        child: "label",
        action: { event: { name: "go", context: { n: 1 } } },
      },
      { id: "label", component: "Text", text: "Go" },
    ]),
  ];
  const onAction = (action, details) => {
    sent.push({ action, details });
    return new Promise((resolve) => {
      settle = resolve;
    });
  };
  const surface = surfacePrimitive({ data: { messages }, onAction });
  const button = surface.get().root.key;
  surface.api.press(button);
  surface.api.press(button);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].action.name, "go");
  assert.deepEqual(sent[0].action.context, { n: 1 });
  assert.equal(surface.get().pending, true);
  assert.equal(surface.get().pressed, button);
  settle();
  await new Promise((resolve) => setTimeout(resolve));
  assert.equal(surface.get().pending, false);
  surface.setOptions({ data: { messages }, readOnly: true, onAction });
  surface.api.press(button);
  assert.equal(sent.length, 1);
});

test("a Modal's trigger opens the dialog and sends nothing", () => {
  const sent = [];
  const surface = surfacePrimitive({
    data: { messages: example("modal") },
    onAction: (action) => sent.push(action),
  });
  const trigger = Object.values(surface.get().nodes).find((view) => view.type === "Button").key;
  surface.api.press(trigger);
  assert.equal(sent.length, 0);
});

test("a reader's refusal is the block's error, never a throw", () => {
  const errors = [];
  const catalog = {
    ...basicCatalog,
    components: { ...basicCatalog.components, Facts: { props: { items: { items: { label: "string" } } } } },
  };
  const surface = surfacePrimitive({
    catalogs: [catalog],
    readers: {
      Facts: ({ items }) => {
        if (!Array.isArray(items) || items.some((item) => item === null))
          throw new Error("An item is missing");
        return { items };
      },
    },
    onError: (error) => errors.push(error),
    data: {
      messages: [
        create([
          { id: "root", component: "Column", children: ["facts", "after"] },
          { id: "facts", component: "Facts", items: [{ label: "A" }, null] },
          { id: "after", component: "Text", text: "Still here" },
        ]),
      ],
    },
  });
  const views = Object.values(surface.get().nodes);
  const facts = views.find((view) => view.type === "Facts");
  assert.equal(facts.error, "An item is missing");
  assert.equal(facts.data, undefined);
  assert.ok(views.some((view) => view.type === "Text" && view.data.text === "Still here"));
  assert.equal(errors.length, 1);
});

test("props of the wrong type read as their defaults", () => {
  const surface = surfacePrimitive({
    data: {
      messages: [
        create([
          { id: "root", component: "Column", children: ["pick", "slide"], justify: 3 },
          {
            id: "pick",
            component: "ChoicePicker",
            options: [null, { label: "A", value: "a" }, { label: 2 }],
            value: ["a", "zzz"],
          },
          { id: "slide", component: "Slider", value: 50, max: 10, steps: 0.4 },
        ]),
      ],
    },
  });
  const views = Object.values(surface.get().nodes);
  const pick = views.find((view) => view.type === "ChoicePicker").data;
  assert.deepEqual(pick.options, [{ label: "A", value: "a" }]);
  assert.deepEqual(pick.value, ["a"]);
  const slide = views.find((view) => view.type === "Slider").data;
  assert.equal(slide.value, 10);
  assert.equal(slide.step, 1);
  assert.equal(views.find((view) => view.type === "Column").data.justify, "start");
});

test("a payload that doesn't continue the last one starts the surface over", () => {
  const surface = surfacePrimitive({ data: { messages: example("login-form") } });
  const before = surface.get().root;
  surface.setOptions({ data: { messages: example("coffee-order") } });
  assert.notEqual(surface.get().root, before);
});

test("a surface started over keeps none of the last one's input", () => {
  const field = (label) =>
    create([{ id: "root", component: "TextField", label, value: { "@path": "/name" } }], { name: "" });
  const surface = surfacePrimitive({ data: { messages: [field("Name")] } });
  surface.api.change("root", "Ada");
  assert.deepEqual(surface.get().touched, ["root"]);
  surface.setOptions({ data: { messages: [field("Full name")] } });
  assert.deepEqual(surface.get().touched, []);
  assert.equal(surface.get().nodes.root.data.value, "");
  assert.equal(surface.get().generation, 1, "blocks drop what they kept, like a chosen tab");
});

test("a field with a literal value keeps the person's input through later updates", () => {
  const messages = [
    create(
      [
        { id: "root", component: "Column", children: ["note", "name"] },
        { id: "note", component: "TextField", label: "Note", value: "Draft" },
        { id: "name", component: "TextField", label: "Name", value: { "@path": "/name" } },
      ],
      { name: "" },
    ),
  ];
  const surface = surfacePrimitive({ data: { messages } });
  const keyOf = (label) => Object.values(surface.get().nodes).find((view) => view.data.label === label).key;
  surface.api.change(keyOf("Note"), "Typed");
  surface.api.change(keyOf("Name"), "Ada");
  surface.setOptions({ data: { messages: [...messages, data("/name", "Grace")] } });
  const note = surface.api.blockState(keyOf("Note"), "TextField", surface.get());
  assert.equal(note.defaultValue, "Typed");
});

test("a Modal opened inside another keeps the outer one open, and closing the outer closes both", () => {
  const surface = surfacePrimitive({
    data: {
      messages: [
        create([
          { id: "root", component: "Modal", trigger: "open", content: "inner" },
          { id: "open", component: "Button", child: "openText", action: { event: { name: "x" } } },
          { id: "openText", component: "Text", text: "Open" },
          { id: "inner", component: "Modal", trigger: "more", content: "body" },
          { id: "more", component: "Button", child: "moreText", action: { event: { name: "y" } } },
          { id: "moreText", component: "Text", text: "More" },
          { id: "body", component: "Text", text: "Body" },
        ]),
      ],
    },
  });
  const modals = Object.values(surface.get().nodes)
    .filter((view) => view.type === "Modal")
    .map((view) => view.key);
  // The press lands on the trigger inside the Modal's own part.
  for (const key of modals) {
    const el = {};
    surface.api.pressModal(key, { target: { closest: () => ({ closest: () => el }) } }, el);
  }
  const open = () => modals.map((key) => surface.api.blockState(key, "Modal", surface.get()).open);
  assert.deepEqual(open(), [true, true]);
  surface.api.closeModal(modals[0]);
  assert.deepEqual(open(), [false, false]);
});

test("a date and time keeps the half entered first, and writes the value once both are in", () => {
  const surface = surfacePrimitive({
    data: {
      messages: [
        create(
          [
            {
              id: "root",
              component: "DateTimeInput",
              label: "When",
              enableDate: true,
              enableTime: true,
              value: { "@path": "/at" },
            },
          ],
          { at: "" },
        ),
      ],
    },
  });
  surface.api.change("root", "2026-03-04", "date");
  assert.equal(surface.get().nodes.root.data.value, "");
  assert.equal(surface.api.blockState("root", "DateTimeInput", surface.get()).defaultDate, "2026-03-04");
  surface.api.change("root", "10:30", "time");
  assert.equal(surface.get().nodes.root.data.value, "2026-03-04T10:30:00");
});

test("a date entered alone is dropped once the value changes, and doesn't come back when it's cleared", () => {
  const field = create(
    [
      {
        id: "root",
        component: "DateTimeInput",
        label: "When",
        enableDate: true,
        enableTime: true,
        value: { "@path": "/at" },
      },
    ],
    { at: "" },
  );
  const surface = surfacePrimitive({ data: { messages: [field] } });
  surface.api.change("root", "2026-03-04", "date");
  const later = [field, data("/at", "2026-05-06T08:00:00")];
  surface.setOptions({ data: { messages: later } });
  surface.api.blockState("root", "DateTimeInput", surface.get());
  surface.setOptions({ data: { messages: [...later, data("/at", "")] } });
  assert.equal(surface.api.blockState("root", "DateTimeInput", surface.get()).defaultDate, null);
});

test("a Button named by its Icon reads the Icon's new name", () => {
  const surface = surfacePrimitive({
    data: {
      messages: [
        create(
          [
            { id: "root", component: "Button", child: "icon", action: { event: { name: "next" } } },
            { id: "icon", component: "Icon", name: { "@path": "/icon" } },
          ],
          { icon: "add" },
        ),
      ],
    },
  });
  const before = surface.get().nodes.root;
  surface.setOptions({
    data: {
      messages: [
        create(
          [
            { id: "root", component: "Button", child: "icon", action: { event: { name: "next" } } },
            { id: "icon", component: "Icon", name: { "@path": "/icon" } },
          ],
          { icon: "add" },
        ),
        data("/icon", "skipNext"),
      ],
    },
  });
  assert.notEqual(surface.get().nodes.root, before);
});

test("formatDate prints quoted text as written, as live-invitation-builder's date line does", () => {
  const surface = surfacePrimitive({ data: { messages: example("live-invitation-builder") } });
  const texts = Object.values(surface.get().nodes)
    .filter((view) => view.type === "Text")
    .map((view) => view.data.text);
  assert.ok(
    texts.some((text) => text.includes("Tuesday, July 15, 2025 at 7:00 PM")),
    texts.join(" | "),
  );
});
