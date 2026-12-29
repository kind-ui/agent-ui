import assert from "node:assert/strict";
import { test } from "node:test";
import { contextMeterPrimitive } from "@kind-ui/agent-ui/core";

const rootAttrs = (meter) => contextMeterPrimitive.slots.root.attrs(meter.get(), meter.part("root"));

test("block marks the root so the meter fills its row", () => {
  const meter = contextMeterPrimitive({ used: 10, size: 100, block: true });
  try {
    assert.equal(rootAttrs(meter)["data-block"], "");
    meter.setOptions({ used: 10, size: 100 });
    assert.equal(rootAttrs(meter)["data-block"], undefined);
  } finally {
    meter.destroy();
  }
});
