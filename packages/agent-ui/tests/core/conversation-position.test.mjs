import assert from "node:assert/strict";
import { test } from "node:test";
import { firstInView, indexOfKey } from "../../dist/core/conversation/position.js";

const rows = [
  { index: 10, key: "m10", start: 1000, size: 80 },
  { index: 11, key: "m11", start: 1080, size: 240 },
  { index: 12, key: "m12", start: 1320, size: 60 },
];

test("the first row in view is the first that reaches below the top, with the offset into it", () => {
  assert.deepEqual(firstInView(rows, 1000), { key: "m10", offset: 0 });
  assert.deepEqual(firstInView(rows, 1200), { key: "m11", offset: 120 });
  // A row that ends exactly at the top is out of view.
  assert.deepEqual(firstInView(rows, 1080), { key: "m11", offset: 0 });
});

test("kept rows above the view are skipped", () => {
  const kept = [{ index: 2, key: "m2", start: 200, size: 90 }, ...rows];
  assert.deepEqual(firstInView(kept, 1100), { key: "m11", offset: 20 });
});

test("above the first row, in the space before it, the offset is negative", () => {
  assert.deepEqual(firstInView(rows, 990), { key: "m10", offset: -10 });
});

test("past the last row reads the last row, and no rows read nothing", () => {
  assert.deepEqual(firstInView(rows, 5000), { key: "m12", offset: 3680 });
  assert.equal(firstInView([], 0), undefined);
});

test("a key is found by index, and a key that's gone is -1", () => {
  const keyOf = (index) => `m${index}`;
  assert.equal(indexOfKey("m40", 100, keyOf), 40);
  assert.equal(indexOfKey("m0", 100, keyOf), 0);
  assert.equal(indexOfKey("m100", 100, keyOf), -1);
});
