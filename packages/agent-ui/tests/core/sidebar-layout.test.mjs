import assert from "node:assert/strict";
import { test } from "node:test";

// UI SDK keeps an instance, which attaches its controller, only where there's a document.
globalThis.document = { addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [] };
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.getComputedStyle = () => ({ fontSize: "16px" });
let frames = [];
globalThis.requestAnimationFrame = (run) => frames.push(run);
globalThis.cancelAnimationFrame = () => {};
const flushFrames = () => {
  const due = frames;
  frames = [];
  for (const run of due) run();
};

const { createSidebarController, sidebarPrimitive } = await import("@kind-ui/agent-ui/core");
const { resizable } = await import("@ui-sdk/core/resizable");

/** A sidebar and the Resizable its layers render, 1,000px wide, with the panel open at `defaultSize`. */
const mount = (options = {}) => {
  const layouts = [];
  const sidebar = sidebarPrimitive({
    storageKey: "app",
    defaultSize: "240px",
    minSize: "160px",
    maxSize: "480px",
    onLayoutChange: (layout, details) => layouts.push({ layout, reason: details.reason }),
    ...options,
  });
  const { resizable: props } = sidebar.api.rootState(sidebar.get());
  const panel = sidebar.api.panelState(sidebar.get()).resizablePanel;
  const group = resizable({ controller: props.controller, onLayoutChange: props.onLayoutChange });
  group.api.internal.setPanels(["app-sidebar", "app-inset"], [panel, {}], 1000);
  sidebar.api.bindPanel();
  flushFrames();
  return {
    sidebar,
    group,
    layouts,
    width: () => Math.round((props.controller.getLayout()[0] / 100) * 1000),
    destroy: () => {
      group.destroy();
      sidebar.destroy();
    },
  };
};

test("Sidebar resetSize gives the open panel its resetSize, else its defaultSize", () => {
  for (const [resetSize, expected] of [
    [undefined, 240],
    ["320px", 320],
  ]) {
    const view = mount(resetSize ? { resetSize } : {});
    try {
      assert.equal(view.width(), 240);
      view.sidebar.api.rootState(view.sidebar.get()).resizable.controller.resize("app-sidebar", "400px");
      assert.equal(view.width(), 400);
      view.layouts.length = 0;
      assert.equal(view.sidebar.api.resetSize(), true);
      assert.equal(view.width(), expected);
      assert.equal(view.layouts.at(-1).reason, "handle-reset");
      assert.equal(view.sidebar.api.resetSize(), false, "already that wide");
    } finally {
      view.destroy();
    }
  }
});

test("A sidebar controller resets the width from outside", () => {
  const controller = createSidebarController();
  const view = mount({ controller });
  try {
    view.sidebar.api.rootState(view.sidebar.get()).resizable.controller.resize("app-sidebar", "400px");
    assert.equal(controller.resetSize(), true);
    assert.equal(view.width(), 240);
    assert.equal(controller.isExpanded(), true);
  } finally {
    view.destroy();
  }
});

test("Sidebar resetSize does nothing while the panel is closed", () => {
  const view = mount({ defaultOpen: false });
  try {
    assert.equal(view.sidebar.api.isExpanded(), false);
    assert.equal(view.sidebar.api.resetSize(), false);
  } finally {
    view.destroy();
  }
});

test("A double-click on the open panel's handle resets its width instead of closing it", async () => {
  const view = mount();
  try {
    const { controller } = view.sidebar.api.rootState(view.sidebar.get()).resizable;
    controller.resize("app-sidebar", "400px");
    view.layouts.length = 0;
    let canceled = false;
    view.sidebar.api.layoutChange([0, 100], {
      reason: "collapse",
      event: { type: "dblclick" },
      cancel: () => {
        canceled = true;
      },
      canceled: false,
    });
    assert.equal(canceled, true);
    assert.deepEqual(view.layouts, [], "the host doesn't hear the collapse");
    await Promise.resolve();
    assert.equal(view.width(), 240);
    assert.equal(view.sidebar.api.isExpanded(), true);
    assert.equal(view.layouts.at(-1).reason, "handle-reset");
  } finally {
    view.destroy();
  }
});

test("Sidebar hands other layout changes to onLayoutChange, which can cancel them", () => {
  const view = mount({
    onLayoutChange: (_layout, details) => {
      if (details.reason === "drag") details.cancel();
    },
  });
  try {
    let canceled = false;
    view.sidebar.api.layoutChange([50, 50], {
      reason: "drag",
      cancel: () => {
        canceled = true;
      },
      canceled: false,
    });
    assert.equal(canceled, true);
  } finally {
    view.destroy();
  }
});

test("Sidebar fits the open panel into new minSize and maxSize a frame later", () => {
  const view = mount();
  try {
    const calls = [];
    const { resize } = view.group.api;
    // In the page, `resize` reads the Resizable panels' new bounds before it fits the panel into them.
    view.group.api.resize = (...args) => {
      calls.push(args);
      return resize(...args);
    };
    view.sidebar.setOptions({ storageKey: "app", defaultSize: "240px", minSize: "300px", maxSize: "480px" });
    assert.deepEqual(calls, [], "it waits for the panel's new bounds");
    flushFrames();
    assert.deepEqual(calls, [["app-sidebar", 24, { reason: "resize" }]]);
    view.sidebar.setOptions({ storageKey: "app", defaultSize: "240px", minSize: "300px", maxSize: "480px" });
    flushFrames();
    assert.equal(calls.length, 1, "unchanged bounds fit nothing");
  } finally {
    view.destroy();
  }
});
