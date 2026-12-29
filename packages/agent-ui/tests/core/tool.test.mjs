import assert from "node:assert/strict";
import { test } from "node:test";
import {
  approvalLabel,
  humanizeToolName,
  toolFileChanges,
  toolPrimitive,
  toolStatus,
  toolValue,
} from "@kind-ui/agent-ui/core";

const call = (fields) => ({
  toolCallId: "t1",
  name: "search_docs",
  dynamic: false,
  input: { state: "ready", value: { query: "steps" } },
  ...fields,
});
const approval = (state, fields) => ({ approvalId: "a1", generation: 1, state, ...fields });

test("a command disclosure is opt-in and collapses again for a replacement command", () => {
  const tool = toolPrimitive({ call: call() });
  assert.equal(tool.get().command, "");
  tool.setOptions({ call: call(), command: "pwd\nls\nwhoami\nuname\nprintf done" });
  assert.equal(tool.get().command, "pwd\nls\nwhoami\nuname\nprintf done");
  tool.api.toggleCommand();
  assert.equal(tool.get().commandExpanded, true);
  tool.setOptions({ call: call(), command: "printf next" });
  assert.equal(tool.get().commandExpanded, false);
  tool.destroy();
});

test("status follows the call", () => {
  assert.equal(toolStatus(call({ input: { state: "streaming", value: {} } })), "running");
  assert.equal(toolStatus(call({ approval: approval("requested") })), "awaiting-input");
  assert.equal(toolStatus(call({ approval: approval("submit-failed") })), "awaiting-input");
  assert.equal(
    toolStatus(call({ approval: approval("responded", { decision: { approved: true } }) })),
    "running",
  );
  assert.equal(toolStatus(call({ output: { state: "preliminary", value: 1 } })), "running");
  assert.equal(toolStatus(call({ output: { state: "available", value: null } })), "complete");
  assert.equal(toolStatus(call({ outcome: "denied" })), "cancelled");
  assert.equal(toolStatus(call({ outcome: "cancelled" })), "cancelled");
});

test("an outcome wins over an approval and output", () => {
  assert.equal(
    toolStatus(
      call({ outcome: "error", approval: approval("requested"), output: { state: "available", value: 1 } }),
    ),
    "error",
  );
});

test("falsy output is shown as itself", () => {
  for (const [value, code] of [
    [0, "0"],
    [false, "false"],
    ["", '""'],
    [null, "null"],
    [undefined, "undefined"],
  ])
    assert.deepEqual(toolValue(value), { kind: "code", code });
});

test("text output is markdown", () =>
  assert.deepEqual(toolValue("**ok**"), { kind: "markdown", text: "**ok**" }));

test("objects are indented JSON, and a cycle falls back to its string", () => {
  assert.deepEqual(toolValue({ hits: [1] }), { kind: "code", code: '{\n  "hits": [\n    1\n  ]\n}' });
  const cycle = {};
  cycle.self = cycle;
  assert.deepEqual(toolValue(cycle), { kind: "code", code: "[object Object]" });
});

test("an object of up to three scalars is one line", () => {
  assert.deepEqual(toolValue({ filter: "client", n: 2, ok: null }), {
    kind: "code",
    code: '{ "filter": "client", "n": 2, "ok": null }',
  });
  assert.deepEqual(toolValue({ a: 1, b: 2, c: 3, d: 4 }), {
    kind: "code",
    code: '{\n  "a": 1,\n  "b": 2,\n  "c": 3,\n  "d": 4\n}',
  });
  assert.deepEqual(toolValue({}), { kind: "code", code: "{}" });
});

test("approval labels", () => {
  assert.equal(approvalLabel(undefined), undefined);
  assert.equal(approvalLabel(approval("requested")), "Waiting for approval");
  assert.equal(approvalLabel(approval("submitting")), "Sending decision");
  assert.equal(approvalLabel(approval("submit-failed")), "Decision not sent");
  assert.equal(approvalLabel(approval("responded", { decision: { approved: true } })), "Approved");
  assert.equal(approvalLabel(approval("responded", { decision: { approved: false } })), "Denied");
  assert.equal(approvalLabel(approval("auto", { decision: { approved: false } })), "Denied automatically");
  assert.equal(approvalLabel(approval("auto", { decision: { approved: true } })), "Approved automatically");
});

test("a tool's name reads as words when nothing titles it", () => {
  assert.equal(humanizeToolName("search_code"), "Search code");
  assert.equal(humanizeToolName("createReminder"), "Create reminder");
  assert.equal(humanizeToolName("github.list-issues"), "Github list issues");
  assert.equal(humanizeToolName("URL"), "Url");
});

test("Retry is offered on a failed call with `onRetry`, and locked while its promise is pending", async () => {
  const asked = [];
  let settle;
  const onRetry = (details) => {
    asked.push(details.reason);
    return new Promise((resolve) => (settle = resolve));
  };
  const tool = toolPrimitive({ call: call({ outcome: "error" }), onRetry });
  tool.api.retry();
  assert.deepEqual(asked, ["imperative"]);
  assert.equal(tool.api.retry, undefined);
  settle();
  await new Promise((resolve) => setTimeout(resolve));
  assert.equal(typeof tool.api.retry, "function", "a host may write a repeat failure that keeps the status");
  tool.setOptions({ call: call({ input: { state: "ready", value: {} } }), onRetry });
  assert.equal(tool.api.retry, undefined, "a running call has nothing to retry");
  tool.setOptions({ call: call({ outcome: "error" }) });
  assert.equal(tool.api.retry, undefined);
});

test("the result is the output's value under its kind: the resultKind, else the call's name", () => {
  const output = { state: "preliminary", value: [] };
  const tool = toolPrimitive({ call: call({ output }) });
  assert.deepEqual(
    {
      kind: tool.get().result.kind,
      value: tool.get().result.value,
      preliminary: tool.get().result.preliminary,
    },
    { kind: "search_docs", value: output.value, preliminary: true },
  );
  tool.setOptions({ call: call({ output }), resultKind: "web-search" });
  assert.equal(tool.get().result.kind, "web-search");
  tool.setOptions({ call: call() });
  assert.equal(tool.get().result, undefined);
});

test("the input is handed to an input renderer under the same kind as the result", () => {
  const tool = toolPrimitive({ call: call({ input: { state: "streaming", value: { query: "st" } } }) });
  const view = tool.get().inputView;
  assert.deepEqual(
    { kind: view.kind, value: view.value, streaming: view.streaming },
    { kind: "search_docs", value: { query: "st" }, streaming: true },
  );
  tool.setOptions({ call: call(), resultKind: "web-search" });
  assert.equal(tool.get().inputView.kind, "web-search");
  assert.equal(tool.get().inputView.streaming, false);
  tool.destroy();
});

test("inputHidden leaves the input and its copy out", () => {
  const tool = toolPrimitive({ call: call() });
  assert.equal(typeof tool.api.copyInput, "function");
  tool.setOptions({ call: call(), inputHidden: true });
  assert.equal(tool.get().inputHidden, true);
  assert.equal(tool.api.copyInput, undefined, "a hidden input can't be copied");
  tool.destroy();
});

test("a renderer-owned output is still present but cannot be copied through Tool", () => {
  const output = { state: "preliminary", value: { path: "auth.ts" } };
  const tool = toolPrimitive({ call: call({ output }), resultKind: "file-change" });
  assert.equal(typeof tool.api.copyOutput, "function");
  tool.setOptions({ call: call({ output }), resultKind: "file-change", outputChrome: false });
  assert.equal(tool.get().result.value, output.value);
  assert.equal(tool.get().outputChrome, false);
  assert.equal(tool.api.copyOutput, undefined);
  tool.destroy();
});

test("file changes read one change or a list, counting lines from the diff when the counts are missing", () => {
  const diff = "--- a/auth.ts\n+++ b/auth.ts\n@@ -1,2 +1,3 @@\n-old\n+new\n+more\n same";
  assert.deepEqual(toolFileChanges({ path: "auth.ts", diff }), [
    {
      path: "auth.ts",
      added: "+2",
      removed: "\u22121",
      summary: "2 lines added, 1 line removed",
      diff,
      diffLabel: "auth.ts diff",
    },
  ]);
  const [rename, write] = toolFileChanges([
    { path: "old.ts", added: 0, removed: 0 },
    { path: "new.ts", added: 12 },
  ]);
  assert.deepEqual([rename.added, rename.removed, rename.summary], ["", "", ""]);
  assert.deepEqual([write.added, write.removed, write.summary], ["+12", "", "12 lines added"]);
  assert.equal(toolFileChanges(undefined), undefined);
  assert.equal(toolFileChanges([]), undefined);
  assert.equal(
    toolFileChanges({ id: "item_1", nodeId: "n" }),
    undefined,
    "a value without a path isn't a change",
  );
  assert.equal(toolFileChanges([{ path: "a.ts" }, { added: 1 }]), undefined);
  const value = [{ path: "a.ts", added: 1 }];
  assert.equal(toolFileChanges(value), toolFileChanges(value), "the same value gives the same rows");
});
