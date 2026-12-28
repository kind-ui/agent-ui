import assert from "node:assert/strict";
import { test } from "node:test";
import * as core from "@kind-ui/agent-ui/core";

const { nextFollowState } = core;

test("observe mode follows the viewport without writing its scroll position", () => {
  let writes = 0;
  const viewport = Object.assign(new EventTarget(), {
    children: [],
    ownerDocument: {},
    style: {
      getPropertyValue: () => "",
      getPropertyPriority: () => "",
      setProperty: () => {},
      removeProperty: () => {},
    },
    getBoundingClientRect: () => ({ top: 0, bottom: 100 }),
    scrollHeight: 500,
    clientHeight: 100,
  });
  let top = 400;
  Object.defineProperty(viewport, "scrollTop", {
    get: () => top,
    set: () => writes++,
  });
  const jumps = [];
  const follow = core.createFollowController({
    follow: "observe",
    initialCount: 5,
    scrollToIndex: (index) => jumps.push(index),
  });
  const disconnect = follow.connect(viewport);
  assert.equal(follow.get().following, true);
  top = 100;
  viewport.dispatchEvent(new Event("scroll"));
  follow.update(6);
  assert.deepEqual(follow.get(), { atBottom: false, following: false, unread: 1 });
  follow.jump();
  assert.deepEqual(follow.get(), { atBottom: false, following: true, unread: 0 });
  top = 400;
  viewport.dispatchEvent(new Event("scroll"));
  assert.deepEqual(follow.get(), { atBottom: true, following: true, unread: 0 });
  follow.jump();
  follow.pin();
  assert.deepEqual(jumps, [5, 5, 5]);
  viewport.scrollHeight = 600;
  follow.refresh();
  assert.deepEqual(follow.get(), { atBottom: false, following: false, unread: 0 });
  follow.update(7);
  assert.equal(follow.get().unread, 1);
  disconnect();
  assert.equal(writes, 0);
});

test("reset changes the list count without disconnecting or clearing host measurements", async () => {
  const { followBinding } = await import("../../dist/core/conversation/follow.js");
  const viewport = Object.assign(new EventTarget(), {
    ownerDocument: {},
    scrollTop: 0,
    scrollHeight: 500,
    clientHeight: 100,
  });
  const measurements = new Map([[2, 120]]);
  const follow = core.createFollowController({
    follow: "observe",
    initialCount: 10,
    getItemOffset: (index) => measurements.get(index),
  });
  const disconnect = follow.connect(viewport);
  follow.update(12);
  viewport.scrollTop = 400;
  follow.reset({ count: 30 });
  assert.equal(follow.get().unread, 0);
  assert.equal(follow.get().following, true);
  assert.equal(follow[followBinding].viewport, viewport);
  assert.equal(follow[followBinding].getItemOffset(2), 120);
  viewport.scrollTop = 0;
  follow.reset({ count: 30 });
  assert.equal(follow.get().following, false);
  follow.update(31);
  assert.equal(follow.get().unread, 1);
  disconnect();
});

test("a host reports appended history separately from prepends and resets", () => {
  const follow = core.createFollowController({ initial: false, initialCount: 10 });
  const unread = [];
  const unsubscribe = follow.subscribe(() => unread.push(follow.get().unread));
  follow.update(12);
  follow.update(15, "prepend");
  follow.update(16);
  assert.equal(follow.get().unread, 3);
  follow.update(30, "reset");
  assert.equal(follow.get().unread, 0);
  unsubscribe();
  follow.update(31);
  assert.deepEqual(unread, [2, 3, 0]);
});

test("jump reaches the host virtualizer's last row and resumes following", () => {
  const calls = [];
  const follow = core.createFollowController({
    initial: false,
    initialCount: 8,
    scrollToIndex: (...args) => calls.push(args),
  });

  follow.update(10);
  follow.jump("smooth");
  assert.deepEqual(calls, [[9, { behavior: "smooth" }]]);
  assert.equal(follow.get().following, true);
  assert.equal(follow.get().unread, 0);
});

test("host visibility reports keyed endpoints once per frame and skips duplicates", (t) => {
  const frames = new Map();
  let frame = 0;
  globalThis.requestAnimationFrame = (run) => {
    frames.set(++frame, run);
    return frame;
  };
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  const paint = () => {
    for (const [id, run] of frames) {
      frames.delete(id);
      run();
    }
  };
  const viewport = Object.assign(new EventTarget(), {
    children: [],
    ownerDocument: {},
    style: new Map(),
    getBoundingClientRect: () => ({ top: 0, bottom: 100 }),
    scrollTop: 115,
    scrollHeight: 500,
    clientHeight: 100,
  });
  viewport.style.getPropertyValue = (key) => viewport.style.get(key) ?? "";
  viewport.style.getPropertyPriority = () => "";
  viewport.style.setProperty = (key, value) => viewport.style.set(key, value);
  viewport.style.removeProperty = (key) => viewport.style.delete(key);
  const keys = ["a", "b", "c", "d"];
  let visible = [1, 2];
  const ranges = [];
  const follow = core.createFollowController({
    initial: false,
    initialCount: keys.length,
    rowKey: (index) => keys[index],
    getVisibleRange: () => visible,
    onVisibleRangeChange: (range) => ranges.push(range),
  });
  const disconnect = follow.connect(viewport);
  follow.refresh();
  follow.refresh();
  assert.equal(frames.size, 1);
  paint();
  assert.deepEqual(ranges, [{ first: { index: 1, key: "b" }, last: { index: 2, key: "c" } }]);

  follow.refresh();
  paint();
  assert.equal(ranges.length, 1);

  keys.unshift("older");
  visible = [2, 3];
  follow.update(keys.length, "prepend");
  paint();
  assert.deepEqual(ranges.at(-1), { first: { index: 2, key: "b" }, last: { index: 3, key: "c" } });

  visible = null;
  viewport.dispatchEvent(new Event("scroll"));
  paint();
  assert.equal(ranges.at(-1), null);
  follow.refresh();
  disconnect();
  assert.equal(frames.size, 0);
});

const away = { following: false, newCount: 0, count: 10 };

test("counts messages added while not following, clamping removals at zero", () => {
  const added = nextFollowState(away, { type: "count", count: 12 });
  assert.deepEqual(added, { following: false, newCount: 2, count: 12 });
  assert.deepEqual(nextFollowState(added, { type: "count", count: 9 }), {
    following: false,
    newCount: 0,
    count: 9,
  });
});

test("following resumes and resets the count", () => {
  const added = nextFollowState(away, { type: "count", count: 13 });
  assert.deepEqual(nextFollowState(added, { type: "following", following: true }), {
    following: true,
    newCount: 0,
    count: 13,
  });
});

test("messages added while following are not counted", () => {
  const following = { following: true, newCount: 0, count: 10 };
  assert.deepEqual(nextFollowState(following, { type: "count", count: 14 }), { ...following, count: 14 });
});

test("letting go keeps the count until more arrive", () => {
  const following = { following: true, newCount: 0, count: 10 };
  const released = nextFollowState(following, { type: "following", following: false });
  assert.deepEqual(released, { following: false, newCount: 0, count: 10 });
  assert.equal(nextFollowState(released, { type: "count", count: 11 }).newCount, 1);
});

test("older messages prepended above are never counted as new", () => {
  assert.deepEqual(nextFollowState(away, { type: "prepend", count: 15 }), { ...away, count: 15 });
});
