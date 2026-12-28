import assert from "node:assert/strict";
import { test } from "node:test";
import {
  aggregateStatus,
  stepGroupFinished,
  stepGroupHeaderPrimitive,
  stepGroupMeta,
  stepGroupPrimitive,
  stepGroupSentence,
  stepGroupTitle,
} from "@kind-ui/agent-ui/core";

const kinds = {
  read: { live: "Reading", done: "Read", one: "file", many: "files" },
  edit: { live: "Editing", done: "Edited", one: "file", many: "files" },
  run: { live: "Running", done: "Ran", one: "command", many: "commands" },
  agent: { live: "Running", done: "Ran", one: "agent", many: "agents" },
};
const item = (id, status, kind, target) => ({ id, status, kind, target });

test("a standalone header names host rows without claiming an internal panel", async () => {
  const { slots } = stepGroupHeaderPrimitive;
  const header = stepGroupHeaderPrimitive({ count: 1, meta: "Ready for review" });
  const attrs = () => slots.trigger.attrs(header.get(), header.part("trigger"));
  try {
    assert.equal(attrs()["aria-label"], "1 step, Ready for review");
    assert.equal(attrs()["aria-controls"], undefined);
    assert.equal(attrs()["aria-expanded"], "false");
    assert.equal(slots.content, undefined);
    assert.equal(slots.viewport, undefined);
    header.api.expand();
    assert.equal(attrs()["aria-expanded"], "true");
    header.setOptions({ count: 2, meta: "" });
    await Promise.resolve();
    assert.equal(attrs()["aria-label"], "2 steps");
    assert.equal(slots.meta.present(header.get()), false);
  } finally {
    header.destroy();
  }
});

test("a header given controls names the host's rows", () => {
  const { slots } = stepGroupHeaderPrimitive;
  const header = stepGroupHeaderPrimitive({ count: 2, controls: " row-a row-b " });
  const trigger = header.part("trigger");
  try {
    assert.equal(slots.trigger.attrs(header.get(), trigger)["aria-controls"], "row-a row-b");
    header.setOptions({ count: 2 });
    assert.equal(slots.trigger.attrs(header.get(), trigger)["aria-controls"], undefined);
  } finally {
    header.destroy();
  }
});

test("the header declares every Step Group option it inherits", () => {
  const dropped = new Set(["minItems", "virtualize", "onRowsChange"]);
  const missing = Object.keys(stepGroupPrimitive.options).filter(
    (key) => !dropped.has(key) && !(key in stepGroupHeaderPrimitive.options),
  );
  assert.deepEqual(missing, []);
});

test("the header requests controlled changes without opening until the host accepts", () => {
  const calls = [];
  const options = {
    open: false,
    autoOpen: "never",
    onOpenChange: (open, { reason }) => calls.push([open, reason]),
  };
  const header = stepGroupHeaderPrimitive(options);
  try {
    header.api.toggle();
    assert.deepEqual(calls, [[true, "trigger-press"]]);
    assert.equal(header.api.isOpen(), false);
    header.setOptions({ ...options, open: true });
    assert.equal(header.api.isOpen(), true);
  } finally {
    header.destroy();
  }
});

test("opt-in work groups seed a bounded first window and keep the total height", () => {
  const items = Array.from({ length: 500 }, (_, index) => item(`tool-${index}`, "complete"));
  const plain = stepGroupPrimitive({ items });
  const group = stepGroupPrimitive({ items, virtualize: true });
  assert.deepEqual(plain.api.getRows(), []);
  const rows = group.api.getRows();
  assert.ok(rows.length > 0 && rows.length < 30);
  assert.equal(rows[0].key, "tool-0");
  assert.ok(group.get().virtualSize > rows.at(-1).start + rows.at(-1).size);
  plain.destroy();
  group.destroy();
});

test("reapplying equivalent items does not republish the unbound work window", async () => {
  const items = [item("one", "complete")];
  const nextItems = [item("first", "complete"), ...items];
  const windows = [];
  const onRowsChange = (rows) => {
    windows.push(rows.map(({ key }) => key));
    if (windows.length === 1) group.setOptions({ virtualize: true, items: [...nextItems], onRowsChange });
  };
  const group = stepGroupPrimitive({ virtualize: true, items, onRowsChange });
  group.setOptions({ virtualize: true, items: nextItems, onRowsChange });
  await new Promise(setImmediate);
  assert.deepEqual(windows, [["first", "one"]]);
  group.destroy();
});

test("the group takes its most urgent child's status", () => {
  assert.equal(aggregateStatus(["complete", "awaiting-input", "error"]), "awaiting-input");
  assert.equal(aggregateStatus(["complete", "error", "running"]), "error");
  assert.equal(aggregateStatus(["complete", "pending"]), "running");
  assert.equal(aggregateStatus(["pending", "pending"]), "pending");
  assert.equal(aggregateStatus(["cancelled", "pending"]), "pending");
  assert.equal(aggregateStatus(["complete", "cancelled"]), "cancelled");
  assert.equal(aggregateStatus(["complete", "complete"]), "complete");
  assert.equal(aggregateStatus([]), "pending");
});

test("the title names targets, joins kinds and caps the clauses", () => {
  assert.equal(
    stepGroupSentence(
      [
        item("1", "complete", "read", "sign-in.ts"),
        item("2", "complete", "read", "session.ts"),
        item("3", "error", "run", "npm test"),
      ],
      kinds,
    ),
    "Read `sign-in.ts`, `session.ts` and ran `npm test`",
  );
  assert.equal(
    stepGroupSentence([item("1", "complete", "read", "a.ts"), item("2", "complete", "read", "a.ts")], kinds),
    "Read `a.ts`",
  );
  const many = [
    ...["a", "b", "c", "d", "e", "f"].map((name) => item(name, "complete", "read", `${name}.ts`)),
    item("g", "complete", "edit", "a.ts"),
    item("h", "complete", "edit", "b.ts"),
    item("i", "complete", "edit", "c.ts"),
    item("j", "complete", "run", "npm test"),
    item("k", "complete"),
    item("l", "complete", "unknown"),
  ];
  assert.equal(stepGroupSentence(many, kinds), "Read 6 files, edited 3 files and 3 other steps");
  assert.equal(
    stepGroupSentence(many, kinds, 3),
    "Read 6 files, edited 3 files, ran 1 command and 2 other steps",
  );
  assert.equal(stepGroupSentence(many), "12 steps");
});

test("while running, the title is the live step; agents and parallel steps count", () => {
  const items = [
    item("1", "complete", "read", "a.ts"),
    item("2", "running", "run", "npm test"),
    item("3", "pending", "run", "npm run lint"),
  ];
  assert.equal(stepGroupTitle({ status: "running", items, kinds }), "Running `npm test`");
  assert.equal(stepGroupTitle({ status: "running", items, kinds, current: "Testing" }), "Testing");
  const agents = [
    item("a", "complete", "agent"),
    item("b", "running", "agent"),
    item("c", "pending", "agent"),
  ];
  assert.equal(stepGroupTitle({ status: "running", items: agents, kinds }), "Running 3 agents");
  assert.equal(
    stepGroupTitle({
      status: "error",
      items: agents.map((each, index) => ({ ...each, status: index ? "complete" : "error" })),
      kinds,
    }),
    "Ran 3 agents",
  );
  const reads = [
    item("1", "running", "read", "a.ts"),
    item("2", "running", "read", "b.ts"),
    item("3", "running", "read", "c.ts"),
  ];
  assert.equal(stepGroupTitle({ status: "running", items: reads, kinds }), "Reading 3 files");
});

test("while waiting, the title is the work so far", () => {
  const items = [
    item("1", "complete", "read", "package.json"),
    item("2", "complete", "read", "build.ts"),
    item("3", "awaiting-input", "run", "rm -rf dist"),
  ];
  assert.equal(
    stepGroupTitle({ status: "awaiting-input", items, kinds }),
    "Read `package.json` and `build.ts`",
  );
  assert.equal(stepGroupMeta({ status: "awaiting-input", items, open: true }), "1 waiting");
  assert.equal(stepGroupMeta({ status: "awaiting-input", items, open: false }), "Waiting for approval");
});

test("the meta says progress, failures and stops in words", () => {
  const running = [
    item("1", "complete"),
    item("2", "complete"),
    item("3", "complete"),
    item("4", "running"),
    item("5", "pending"),
  ];
  assert.equal(stepGroupMeta({ status: "running", items: running, open: false }), "3 of 5");
  const failed = [item("1", "complete"), item("2", "error"), item("3", "complete")];
  assert.equal(
    stepGroupMeta({ status: "error", items: failed, open: false, durationSeconds: 41 }),
    "1 failed · 41 sec",
  );
  assert.equal(
    stepGroupMeta({ status: "error", items: [item("1", "complete")], open: false, durationSeconds: 12 }),
    "Failed after 12 sec",
  );
  assert.equal(
    stepGroupMeta({ status: "cancelled", items: failed, open: false, durationSeconds: 41 }),
    "Stopped after 41 sec",
  );
  assert.equal(
    stepGroupMeta({ status: "complete", items: failed, open: false, durationSeconds: 72 }),
    "1 min 12 sec",
  );
  assert.equal(stepGroupMeta({ status: "complete", items: failed, open: false }), "");
});

test("with titleStyle time, finished work reads as how long it took and how many steps", () => {
  const done = Array.from({ length: 14 }, (_, index) => item(String(index), "complete", "read", `f${index}`));
  const time = { titleStyle: "time", kinds, durationSeconds: 125 };
  assert.equal(stepGroupTitle({ status: "complete", items: done, ...time }), "Worked for 2 min 5 sec");
  assert.equal(stepGroupMeta({ status: "complete", items: done, open: false, ...time }), "14 steps");
  assert.equal(stepGroupTitle({ status: "complete", items: done, titleStyle: "time" }), "Worked");
  const failed = [...done.slice(1), item("x", "error")];
  assert.equal(stepGroupTitle({ status: "error", items: failed, ...time }), "Worked for 2 min 5 sec");
  assert.equal(
    stepGroupMeta({ status: "error", items: failed, open: false, ...time }),
    "1 failed · 14 steps",
  );
  assert.equal(stepGroupTitle({ status: "cancelled", items: done, ...time }), "Stopped after 2 min 5 sec");
  assert.equal(stepGroupMeta({ status: "cancelled", items: done, open: false, ...time }), "14 steps");
  // Still running, it reads the live step, as without it.
  const running = [item("a", "complete", "read", "a.ts"), item("b", "running", "run", "npm test")];
  assert.equal(stepGroupTitle({ status: "running", items: running, ...time }), "Running `npm test`");
  assert.equal(stepGroupMeta({ status: "running", items: running, open: false, ...time }), "1 of 2");

  const instance = stepGroupPrimitive({ items: done, titleStyle: "time", durationSeconds: 125 });
  assert.equal(instance.get().name, "Worked for 2 min 5 sec, 14 steps");
  instance.destroy();
});

test("steps finishing together read as one sentence", () => {
  assert.equal(
    stepGroupFinished(
      [item("a", "complete", "agent"), item("b", "error", "agent"), item("c", "complete", "agent")],
      kinds,
    ),
    "3 agents finished, 1 failed",
  );
  assert.equal(
    stepGroupFinished([item("a", "complete", "read"), item("b", "cancelled", "run")], kinds),
    "2 steps finished, 1 stopped",
  );
});

test("with controls, the trigger controls the group's own content and the host's rows", () => {
  const items = [item("a", "running"), item("b", "pending"), item("c", "pending")];
  const group = stepGroupPrimitive({ items, controls: " row-a row-b " });
  const { slots } = stepGroupPrimitive;
  const trigger = group.part("trigger");
  const content = group.part("content");
  assert.equal(slots.content.present?.(group.get(), content) ?? true, true);
  const id = slots.content.attrs(group.get(), content).id;
  assert.equal(slots.trigger.attrs(group.get(), trigger)["aria-controls"], `${id} row-a row-b`);
  group.setOptions({ items });
  assert.equal(slots.trigger.attrs(group.get(), trigger)["aria-controls"], id);
  group.destroy();
});
