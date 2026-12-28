import assert from "node:assert/strict";
import { test } from "node:test";
import { approvalModePrimitive } from "@kind-ui/agent-ui/core";

const modes = [
  { value: "ask", label: "Ask every time" },
  { value: "full", label: "Full access", danger: true },
];

test("setValue refuses unknown modes and what the owner cancels, and names the trigger by the mode", () => {
  const calls = [];
  const instance = approvalModePrimitive({
    modes,
    defaultValue: "ask",
    onValueChange: (value, details) => {
      calls.push([value, details.reason]);
      if (value === "full" && calls.length === 1) details.cancel();
    },
  });
  const { api } = instance;
  assert.equal(api.setValue("nope"), false);
  assert.equal(api.setValue("ask"), true);
  assert.equal(api.setValue("full"), false);
  assert.equal(api.getValue(), "ask");
  assert.equal(api.setValue("full"), true);
  assert.equal(api.getValue(), "full");
  assert.deepEqual(calls, [
    ["full", "imperative"],
    ["full", "imperative"],
  ]);
  assert.equal(api.triggerState(instance.get())["aria-label"], "Approvals, Full access, risky");
});

test("a value that isn't one of the modes chooses none, and disabled offers no setValue", () => {
  const instance = approvalModePrimitive({ modes, value: "zzz", disabled: true });
  assert.equal(instance.api.getValue(), undefined);
  assert.equal(instance.api.contentState(instance.get()).value, null);
  assert.equal(instance.api.setValue, undefined);
  assert.deepEqual(instance.api.getModes(), []);
});

test("without modes the menu offers APPROVAL_MODES with Ask first chosen, and [] offers none", () => {
  const preset = approvalModePrimitive({});
  assert.deepEqual(
    preset.api.getModes().map((mode) => [mode.value, mode.danger === true]),
    [
      ["ask", false],
      ["edits", false],
      ["full", true],
    ],
  );
  assert.equal(preset.api.getValue(), "ask");
  assert.equal(preset.api.setValue("full"), true);
  assert.equal(preset.api.triggerState(preset.get())["aria-label"], "Approvals, Full access, risky");
  const none = approvalModePrimitive({ modes: [] });
  assert.equal(none.api.getValue(), undefined);
  assert.equal(none.api.setValue, undefined);
});

test("disabled modes show a reason and refuse person and agent selection", () => {
  const calls = [];
  const instance = approvalModePrimitive({
    modes: [
      ...modes,
      { value: "edits", label: "Allow edits", disabled: true },
      {
        value: "workspace",
        label: "Workspace access",
        description: "Edits files in this workspace",
        disabled: false,
        disabledReason: "Requires workspace trust",
      },
    ],
    defaultValue: "ask",
    onValueChange: (value) => calls.push(value),
  });
  const { api } = instance;
  const { rows } = api.contentState(instance.get());
  assert.equal(rows[2].disabled, true);
  assert.equal(rows[3].disabled, true);
  assert.equal(rows[3].description, "Requires workspace trust");
  assert.deepEqual(
    api.getModes().map(({ value }) => value),
    ["ask", "full"],
  );
  const { onValueChange } = api.partState.menu(instance.get());
  for (const value of ["edits", "workspace"]) {
    assert.equal(api.setValue(value), false);
    let cancelled = false;
    onValueChange(value, {
      group: "mode",
      reason: "item-press",
      source: "keyboard",
      cancel: () => {
        cancelled = true;
      },
    });
    assert.equal(cancelled, true);
  }
  assert.equal(api.getValue(), "ask");
  assert.deepEqual(calls, []);
});

test("a current mode remains selected when it becomes disabled", () => {
  const instance = approvalModePrimitive({ modes, defaultValue: "full" });
  instance.setOptions({ modes: [{ ...modes[1], disabledReason: "Disabled by policy" }] });
  const { api } = instance;
  assert.equal(api.setValue, undefined);
  assert.equal(api.contentState(instance.get()).value, "full");
  assert.equal(api.triggerState(instance.get()).mode.label, "Full access");
});
