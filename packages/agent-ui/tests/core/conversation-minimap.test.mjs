import assert from "node:assert/strict";
import { test } from "node:test";
import {
  followTurnStarts,
  minimapLines,
  minimapWindow,
  rowAt,
  rowStarts,
  toLayout,
} from "../../dist/core/conversation/minimap.js";

test("host turns use measured offsets when available and item indexes otherwise", () => {
  const turns = [{ index: 0 }, { index: 5 }, { index: 9, offset: 910 }];
  assert.deepEqual(
    [...followTurnStarts(turns, 10, 1000, (index) => (index === 5 ? 480 : undefined))],
    [0, 480, 910, 1000],
  );
  assert.deepEqual(
    [...followTurnStarts([{ index: 0 }, { index: 5 }, { index: 9 }], 10, 2000)],
    [0, 1000, 1800, 2000],
  );
  assert.deepEqual(
    [...followTurnStarts([{ index: 2, offset: 800 }, { index: 5 }, { index: 9, offset: 1200 }], 10, 1000)],
    [800, 800, 1000, 1000],
  );
});

test("row starts add the sizes up, with the total last", () => {
  assert.deepEqual([...rowStarts(3, (index) => [10, 20, 30][index])], [0, 10, 30, 60]);
  assert.deepEqual([...rowStarts(0, () => 10)], [0]);
});

test("the row at a point is the last that starts at or before it", () => {
  const starts = rowStarts(3, (index) => [10, 20, 30][index]);
  assert.equal(rowAt(starts, 0), 0);
  assert.equal(rowAt(starts, 9.9), 0);
  assert.equal(rowAt(starts, 10), 1);
  assert.equal(rowAt(starts, 59), 2);
  assert.equal(rowAt(starts, 500), 2);
  assert.equal(rowAt(starts, -5), 0);
  assert.equal(
    rowAt(
      rowStarts(0, () => 0),
      3,
    ),
    -1,
  );
});

test("a scroll position maps into the layout through the rendered rows it falls in", () => {
  // Estimated at 100 each; measured, row 2 starts at 180 and is 40 tall.
  const starts = rowStarts(5, () => 100);
  const rows = [
    { index: 2, key: "2", start: 180, size: 40 },
    { index: 3, key: "3", start: 220, size: 200 },
  ];
  assert.equal(toLayout(rows, starts, 200), 250);
  assert.equal(toLayout(rows, starts, 220), 300);
  assert.equal(toLayout(rows, starts, 320), 350);
  // Outside the rendered rows, the measured total scales into the estimated one.
  assert.equal(toLayout(rows, starts, 0, 1000), 0);
  assert.equal(toLayout(rows, starts, 900, 1000), 450);
});

test("the window is where the view sits, as fractions of the layout", () => {
  const starts = rowStarts(4, () => 100);
  const rows = [0, 1, 2, 3].map((index) => ({ index, key: String(index), start: index * 100, size: 100 }));
  assert.deepEqual(minimapWindow(rows, starts, { top: 100, height: 200, total: 400 }), {
    top: 0.25,
    size: 0.5,
  });
  // Too short a window still shows.
  assert.equal(minimapWindow(rows, starts, { top: 0, height: 1, total: 400 }).size >= 0.02, true);
  // Nothing to scroll fills the track.
  assert.deepEqual(
    minimapWindow(
      [],
      rowStarts(0, () => 0),
      { top: 0, height: 300, total: 0 },
    ),
    {
      top: 0,
      size: 1,
    },
  );
});

test("lines are one gradient of answer blocks and a mark at each turn, in track pixels", () => {
  const starts = rowStarts(4, (index) => [20, 180, 20, 180][index]);
  const turns = [0, 2];
  const lines = minimapLines(starts, turns, 100);
  assert.equal(
    lines,
    "linear-gradient(var(--kind-conversation-minimap-turn) 0px 2px, var(--kind-conversation-minimap-fill) 2px 50px, var(--kind-conversation-minimap-turn) 50px 52px, var(--kind-conversation-minimap-fill) 52px 100px)",
  );
});

test("turns closer than the step merge, so a long thread's gradient stays short", () => {
  const count = 5000;
  const starts = rowStarts(count, () => 50);
  const turns = Array.from({ length: count / 2 }, (_, index) => index * 2);
  const lines = minimapLines(starts, turns, 600);
  const stops = lines.split("var(--kind-conversation-minimap-turn)").length - 1;
  assert.ok(stops <= 200, `${stops} turn marks`);
  assert.ok(stops > 100);
});

test("without turns, the whole thread is one block; nothing to draw is none", () => {
  const starts = rowStarts(2, () => 50);
  assert.equal(
    minimapLines(starts, [], 80),
    "linear-gradient(var(--kind-conversation-minimap-fill) 0px 80px)",
  );
  assert.equal(
    minimapLines(
      rowStarts(0, () => 0),
      [],
      80,
    ),
    "none",
  );
  assert.equal(minimapLines(starts, [0], 0), "none");
});

test("the turn rail's window holds the current turn near its middle and stays inside the thread", async () => {
  const { turnWindow, turnAt, TURN_WINDOW } = await import("../../dist/core/conversation/conversation.js");
  assert.equal(TURN_WINDOW, 15);
  assert.equal(turnWindow(5, 4), 0);
  assert.equal(turnWindow(40, 0), 0);
  assert.equal(turnWindow(40, 20), 13);
  assert.equal(turnWindow(40, 39), 25);
  assert.equal(turnAt([0, 4, 9], 0), 0);
  assert.equal(turnAt([0, 4, 9], 6), 1);
  assert.equal(turnAt([2, 4, 9], 1), 0);
  assert.equal(turnAt([0, 4, 9], 12), 2);
});

test("a turn's time reads as a day and a time, and nothing for a value that isn't a date-time", async () => {
  const { turnTime } = await import("../../dist/core/conversation/turn-preview.js");
  const today = new Date().toISOString().slice(0, 10);
  assert.match(turnTime(`${today}T10:14:00Z`, "en", "UTC"), /^Today, 10:14\sAM$/);
  assert.equal(turnTime("soon", "en", "UTC"), "");
});
