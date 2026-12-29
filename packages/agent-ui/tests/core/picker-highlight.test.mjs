import assert from "node:assert/strict";
import { test } from "node:test";
import { pickerPrimitive } from "@kind-ui/agent-ui/core";

const items = [
  { value: "a", label: "A" },
  { value: "b", label: "B" },
];
const actions = [
  { id: "new", label: "New" },
  { id: "import", label: "Import", disabled: true },
];

const command = (instance) => instance.api.commandState(instance.get());

test("an uncontrolled highlight leaves Command its own, and autoHighlight passes through", () => {
  const instance = pickerPrimitive({ items, actions, onAction() {} });
  try {
    assert.equal("value" in command(instance).props, false);
    assert.equal(command(instance).props.autoHighlight, true);
    instance.setOptions({ items, actions, onAction() {}, autoHighlight: false });
    assert.equal(command(instance).props.autoHighlight, false);
  } finally {
    instance.destroy();
  }
});

test("a controlled highlight names the item's row, and a moved highlight reports the item or null", () => {
  const calls = [];
  const options = { items, actions, onAction() {}, onHighlightChange: (value) => calls.push(value) };
  const instance = pickerPrimitive({ ...options, highlight: "b" });
  try {
    assert.equal(command(instance).props.value, "i:b");
    instance.setOptions({ ...options, highlight: null });
    assert.equal(command(instance).props.value, null);
    const details = { reason: "keyboard", event: new Event("keydown") };
    command(instance).props.onValueChange("i:a", details);
    command(instance).props.onValueChange("a:new", details);
    command(instance).props.onValueChange(null, details);
    assert.deepEqual(calls, ["a", null, null]);
  } finally {
    instance.destroy();
  }
});

test("a disabled footer action can't be run, and its row says so", () => {
  const ran = [];
  const instance = pickerPrimitive({ items, actions, onAction: (id) => ran.push(id) });
  try {
    const footer = command(instance).pages[0].sections.at(-1);
    const row = footer.rows.find((r) => r.option.value === "a:import");
    assert.equal(row.option.disabled, true);
    assert.equal(instance.api.run("import"), false);
    assert.equal(instance.api.run("new"), true);
    assert.deepEqual(ran, ["new"]);
  } finally {
    instance.destroy();
  }
});
