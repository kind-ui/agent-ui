import assert from "node:assert/strict";
import { test } from "node:test";
import { codeBlockPrimitive } from "@kind-ui/agent-ui/core";

test("showCode is controlled: a change asks the owner and waits for the new option", () => {
  const changes = [];
  const onShowCodeChange = (showCode, details) => changes.push([showCode, details.reason]);
  const block = codeBlockPrimitive({ code: "graph TD", showCode: false, onShowCodeChange });
  try {
    assert.equal(block.api.setShowCode(true), true);
    assert.deepEqual(changes, [[true, "imperative"]]);
    assert.equal(block.get().showCode, false);
    block.setOptions({ code: "graph TD", showCode: true, onShowCodeChange });
    assert.equal(block.api.isShowingCode(), true);
  } finally {
    block.destroy();
  }
});

test("defaultShowCode starts on the code, and a canceled change keeps it", () => {
  const block = codeBlockPrimitive({
    code: "graph TD",
    defaultShowCode: true,
    onShowCodeChange: (_showCode, details) => details.cancel(),
  });
  try {
    assert.equal(block.get().showCode, true);
    assert.equal(block.api.setShowCode(false), false);
    assert.equal(block.get().showCode, true);
  } finally {
    block.destroy();
  }
});

test("bounded: false reaches state", () => {
  const block = codeBlockPrimitive({ code: "x", bounded: false });
  try {
    assert.equal(block.get().bounded, false);
  } finally {
    block.destroy();
  }
});
