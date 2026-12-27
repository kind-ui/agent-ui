import assert from "node:assert/strict";
import { test } from "node:test";
import { stepPrimitive, terminalPrimitive, toolPrimitive } from "@kind-ui/agent-ui/core";
import { setAnnouncer } from "../../../../node_modules/@ui-sdk/core/dist/foundation/platform/announce.js";

function present(primitive, instance, slot) {
  return primitive.slots[slot]?.present?.(instance.get(), instance.part(slot)) ?? true;
}

test("closed lazy panels wait for an accepted open and then stay present", () => {
  for (const primitive of [stepPrimitive, toolPrimitive, terminalPrimitive]) {
    const options = { lazy: true, status: "pending" };
    const step = primitive({
      ...options,
      onOpenChange: (_open, details) => details.cancel(),
    });
    const controls = () => primitive.slots.trigger.attrs(step.get(), step.part("trigger"))["aria-controls"];
    try {
      assert.equal(present(primitive, step, "content"), false);
      assert.equal(controls(), undefined);
      step.api.expand();
      assert.equal(present(primitive, step, "content"), false);

      step.setOptions(options);
      step.api.expand();
      assert.equal(present(primitive, step, "content"), true);
      assert.ok(controls());
      step.api.collapse();
      assert.equal(present(primitive, step, "content"), true);
    } finally {
      step.destroy();
    }
  }
});

test("initial, automatic and controlled opens all make lazy content present", () => {
  const options = { lazy: true, status: "pending" };
  const initial = stepPrimitive({ ...options, defaultOpen: true });
  const auto = stepPrimitive(options);
  const controlled = stepPrimitive({ ...options, open: false });
  try {
    assert.equal(present(stepPrimitive, initial, "content"), true);
    assert.equal(present(stepPrimitive, auto, "content"), false);
    auto.setOptions({ ...options, status: "running" });
    assert.equal(present(stepPrimitive, auto, "content"), true);

    controlled.api.expand();
    assert.equal(present(stepPrimitive, controlled, "content"), false);
    controlled.setOptions({ ...options, open: true });
    controlled.setOptions({ ...options, open: false });
    assert.equal(present(stepPrimitive, controlled, "content"), true);
  } finally {
    initial.destroy();
    auto.destroy();
    controlled.destroy();
  }
});

test("terminal fetch state is separate from the run and truncation preserves copyable output", async () => {
  let copied;
  const options = {
    exitCode: 0,
    output: "\x1b[31mavailable\x1b[0m",
    onCopy: (output, details) => {
      copied = output;
      details.cancel();
    },
  };
  const terminal = terminalPrimitive({ ...options, outputStatus: "loading" });
  const outputStatus = () =>
    terminalPrimitive.slots["output-status"]?.state(terminal.get(), terminal.part("output-status")).text;
  try {
    assert.equal(terminal.get().status, "complete");
    assert.match(outputStatus() ?? "", /loading/i);
    assert.equal(present(terminalPrimitive, terminal, "viewport"), false);
    assert.equal(terminal.api.copy, undefined);

    terminal.setOptions({ ...options, outputStatus: "error", outputError: "Log expired." });
    assert.equal(terminal.get().status, "complete");
    assert.equal(outputStatus(), "Log expired.");
    assert.equal(terminal.api.copy, undefined);

    terminal.setOptions({ ...options, outputStatus: "error", outputError: " \t " });
    assert.equal(outputStatus(), "Output couldn’t be loaded.");

    terminal.setOptions({ ...options, outputStatus: "truncated" });
    assert.match(outputStatus() ?? "", /truncated/i);
    assert.equal(present(terminalPrimitive, terminal, "viewport"), true);
    await terminal.api.copy?.();
    assert.equal(copied, "available");
  } finally {
    terminal.destroy();
  }
});

test("an open terminal announces fetch changes once without announcing its initial state", (t) => {
  const heard = [];
  setAnnouncer((text) => heard.push(text));
  t.after(() => setAnnouncer(undefined));
  const options = { exitCode: 0, open: true };
  const terminal = terminalPrimitive(options);
  t.after(() => terminal.destroy());

  terminal.setOptions({ ...options, outputStatus: "loading" });
  terminal.setOptions({ ...options, outputStatus: "loading", output: "cached" });
  terminal.setOptions({ ...options, outputStatus: "error", outputError: "Log expired." });
  terminal.setOptions({ ...options, open: false, outputStatus: "truncated" });
  assert.deepEqual(heard, ["Loading output…", "Log expired."]);
});
