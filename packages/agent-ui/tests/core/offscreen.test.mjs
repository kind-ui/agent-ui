import assert from "node:assert/strict";
import { test } from "node:test";

class FakeObserver {
  static last;
  constructor(callback) {
    this.callback = callback;
    this.targets = new Set();
    FakeObserver.last = this;
  }
  observe(el) {
    this.targets.add(el);
  }
  unobserve(el) {
    this.targets.delete(el);
  }
}

function element(animations) {
  const attributes = new Set();
  return {
    hasAttribute: (name) => attributes.has(name),
    toggleAttribute: (name, on) => (on ? attributes.add(name) : attributes.delete(name)),
    getAnimations: () => animations,
  };
}

function animation(iterations) {
  return {
    playState: "running",
    effect: { getTiming: () => ({ iterations }) },
    pause() {
      this.playState = "paused";
    },
    play() {
      this.playState = "running";
    },
  };
}

test("marks an element offscreen out of view and pauses only its endless script animations", async () => {
  globalThis.IntersectionObserver = FakeObserver;
  try {
    const { pauseOffscreen } = await import("../../dist/core/offscreen.js");
    const loop = animation(Number.POSITIVE_INFINITY);
    const entrance = animation(1);
    const el = element([loop, entrance]);
    const stop = pauseOffscreen(el);
    const observer = FakeObserver.last;
    assert.ok(observer.targets.has(el));

    observer.callback([{ target: el, isIntersecting: false }]);
    assert.equal(el.hasAttribute("data-kind-offscreen"), true);
    assert.equal(loop.playState, "paused");
    assert.equal(entrance.playState, "running");

    observer.callback([{ target: el, isIntersecting: true }]);
    assert.equal(el.hasAttribute("data-kind-offscreen"), false);
    assert.equal(loop.playState, "running");

    observer.callback([{ target: el, isIntersecting: false }]);
    stop();
    assert.equal(observer.targets.has(el), false);
    assert.equal(el.hasAttribute("data-kind-offscreen"), false);
    assert.equal(loop.playState, "running");
  } finally {
    delete globalThis.IntersectionObserver;
  }
});
