import assert from "node:assert/strict";
import { test } from "node:test";
import { terminalPrimitive } from "@kind-ui/agent-ui/core";
import { partPresent, partState } from "@ui-sdk/core/testing";

test("Terminal makes the resize grip available only when enabled and the output can show", () => {
  const approval = { approvalId: "run", generation: 1, state: "requested" };
  const options = { command: "npm test", defaultOpen: true, approval, resizable: true };
  const terminal = terminalPrimitive(options);
  try {
    const canResize = () => partPresent(terminal.part("resize", {}));
    assert.equal(canResize(), false);
    terminal.setOptions({
      ...options,
      approval: { ...approval, state: "responded", decision: { approved: true } },
      output: "Running tests",
    });
    assert.equal(canResize(), true);
  } finally {
    terminal.destroy();
  }
});

test("Terminal keeps the resize layout it mounted with", () => {
  for (const resizable of [undefined, true]) {
    const options = { command: "npm test", defaultOpen: true, resizable };
    const terminal = terminalPrimitive(options);
    try {
      terminal.setOptions({ ...options, resizable: !resizable, output: "Running tests" });
      assert.equal(partPresent(terminal.part("resize", {})), !!resizable);
    } finally {
      terminal.destroy();
    }
  }
});

test("Terminal opens its output at the height it was given", () => {
  for (const [outputHeight, defaultSize] of [
    [undefined, 50],
    [180, "180px"],
  ]) {
    const terminal = terminalPrimitive({
      command: "npm test",
      defaultOpen: true,
      resizable: true,
      output: "x",
      outputHeight,
    });
    try {
      assert.equal(partState(terminal.part("resize", {})).defaultSize, defaultSize);
    } finally {
      terminal.destroy();
    }
  }
});
