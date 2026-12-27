import assert from "node:assert/strict";
import { test } from "node:test";
import { inheritMotion, scopedMotion } from "../../dist/core/motion/scope.js";

// Just enough of an element for `closest("[data-kind-motion]")` and `getRootNode()`; `shadow` makes the top of its
// tree a shadow root's child, hosted by `shadow`.
const node = (attrs = {}, parent = null, shadow = null) => ({
  parentElement: parent,
  getAttribute: (name) => attrs[name] ?? null,
  closest(selector) {
    const name = selector.slice(1, -1);
    for (let el = this; el; el = el.parentElement) if (el.getAttribute(name) !== null) return el;
    return null;
  },
  getRootNode() {
    let top = this;
    while (top.parentElement) top = top.parentElement;
    return top.shadow ? { host: top.shadow } : top;
  },
  shadow,
});

const store = (state) => ({ get: () => state, set: (next) => Object.assign(state, next) });

test("a row takes the motion of the nearest element around it that sets one", () => {
  const page = node({ "data-kind-motion": "reduced" });
  const conversation = node({ "data-kind-motion": "none" }, page);
  const row = node({}, node({}, conversation));
  assert.equal(scopedMotion(row), "none");
  assert.equal(scopedMotion(node({}, node({}, page))), "reduced");
  assert.equal(scopedMotion(node({}, node())), undefined);
});

test("a row inside a shadow root takes the motion of a scope around its host", () => {
  const host = node({}, node({ "data-kind-motion": "reduced" }));
  assert.equal(scopedMotion(node({}, null, host)), "reduced");
  assert.equal(scopedMotion(node({}, node({}, null, host))), "reduced");
  assert.equal(scopedMotion(node({}, node({ "data-kind-motion": "none" }, null, host))), "none");
});

test("a row's own scope attribute is skipped, and a value that isn't a motion mode is ignored", () => {
  assert.equal(scopedMotion(node({ "data-kind-motion": "none" })), undefined);
  assert.equal(scopedMotion(node({}, node({ "data-kind-motion": "fast" }))), undefined);
});

test("the row's own motion wins over the scope, and nothing set means auto", () => {
  const options = { motion: undefined };
  const state = store({ motion: "auto" });
  const motion = inheritMotion(state, () => options);
  const unbind = motion.bind(node({}, node({ "data-kind-motion": "none" })));
  assert.equal(state.get().motion, "none");
  options.motion = "reduced";
  motion.resolve();
  assert.equal(state.get().motion, "reduced");
  options.motion = undefined;
  motion.resolve();
  assert.equal(state.get().motion, "none");
  unbind();
  motion.resolve();
  assert.equal(state.get().motion, "auto");
});
