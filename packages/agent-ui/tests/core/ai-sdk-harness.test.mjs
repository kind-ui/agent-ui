import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  createChatView,
  fromUIMessagePart,
  rendererFor,
  toolDisplay,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import { fromHarness, harnessTools } from "@kind-ui/agent-ui/adapters/ai-sdk/harness";
import { FixtureChat } from "../fixtures/shared/ai-sdk.ts";

const recordedStream = (name) =>
  JSON.parse(
    readFileSync(new URL(`../fixtures/shared/harness-streams/${name}.json`, import.meta.url), "utf8"),
  );

function replay() {
  let controller;
  const transport = {
    sendMessages: async () =>
      new ReadableStream({
        start(each) {
          controller = each;
        },
      }),
    reconnectToStream: async () => null,
  };
  const preset = harnessTools();
  const view = createChatView(preset);
  const chat = new FixtureChat({ id: "harness", transport });
  const answered = [];
  const add = chat.addToolOutput.bind(chat);
  chat.addToolOutput = (output) => {
    answered.push(output);
    return add(output);
  };
  const actions = view.actions(chat);
  const steps = () =>
    new Map(
      view
        .read(chat)
        .messages.flatMap((message) => message.parts)
        .filter((part) => part.type === "step" && part.step.kind === "tool")
        .map((part) => [part.step.call.toolCallId, part.step]),
    );
  const display = (id) => {
    const step = steps().get(id);
    assert.ok(step, `no step ${id}`);
    return toolDisplay(rendererFor(preset, step.call), step, actions);
  };
  return {
    chat,
    view,
    answered,
    steps,
    display,
    start: async () => {
      void chat.sendMessage({ text: "Fix sign in." });
      await waitFor(() => controller !== undefined);
    },
    push: (...chunks) => {
      for (const chunk of chunks) controller.enqueue(chunk);
    },
    close: () => controller.close(),
  };
}

async function waitFor(check) {
  for (let turn = 0; turn < 1000 && !check(); turn++) await new Promise((resolve) => setImmediate(resolve));
  assert.ok(check(), "condition never held");
}

async function played(name) {
  const run = replay();
  await run.start();
  run.push(...recordedStream(name));
  run.close();
  await waitFor(() => run.chat.status === "ready");
  return run;
}

test("harness: a Claude Code run shows each built-in as its component", async () => {
  const { display, steps } = await played("claude-code");
  const kinds = Object.fromEntries([...steps().keys()].map((id) => [id, display(id).kind]));
  assert.deepEqual(kinds, {
    "cc-read": "tool",
    "cc-todo": "row",
    "cc-edit": "tool",
    "cc-bash": "terminal",
    "cc-todo-2": "plan",
    "cc-grep": "tool",
    "cc-agent": "subagent",
    "cc-compact": "row",
    "cc-ask": "question",
  });
  assert.equal(steps().get("cc-read").call.title, "Read `src/sign-in.ts`");
  assert.equal(steps().get("cc-grep").call.title, "Searched for `signIn`");
  assert.equal(steps().get("cc-edit").call.title, "Edited `src/sign-in.ts`");

  assert.equal(steps().get("cc-todo").call.title, "Plan, 1 of 3 done", "the rewritten plan is one line");
  assert.deepEqual(display("cc-todo-2").plan.items, [
    { id: "0", title: "Read sign in", status: "complete" },
    { id: "1", title: "Guard a missing user", status: "complete" },
    { id: "2", title: "Run the tests", status: "complete" },
  ]);
  const [file] = display("cc-edit").files;
  assert.equal(file.path, "src/sign-in.ts");
  assert.equal(file.after, '  if (!user) throw new Error("No user");\n  return session.create(user);');
  assert.equal(file.streaming, false);

  const { terminal } = display("cc-bash");
  assert.equal(terminal.command, "npm test");
  assert.match(terminal.output, /12 passing/);
  assert.equal(terminal.status, "complete");

  assert.deepEqual(display("cc-agent").subagent, {
    label: "Review the change",
    agentName: "code-reviewer",
    status: "complete",
    result: "The guard is **correct**.",
  });

  const compaction = steps().get("cc-compact");
  assert.equal(compaction.call.title, "Compacted the conversation");
  assert.equal(
    display("cc-compact").detail,
    "From 182,000 to 41,000 tokens.\n\nFixed sign in to guard a missing user; tests pass.",
  );

  const { question } = display("cc-ask");
  assert.deepEqual(question.questions, [
    {
      id: "ship",
      prompt: "Commit the fix now?",
      kind: "single",
      options: [
        { value: "yes", label: "Yes, commit" },
        { value: "later", label: "Not yet" },
      ],
      required: true,
    },
  ]);
  assert.equal(question.submitted, undefined);
  assert.equal(typeof question.onSubmit, "function");
});

test("harness: OpenCode's free-string todos, write, bash, glob and agent", async () => {
  const { display, steps } = await played("opencode");
  assert.deepEqual(
    display("oc-todo").plan.items.map(({ title, status }) => [title, status]),
    [
      ["Add a changelog entry", "complete"],
      ["Write the release notes", "running"],
      ["Tag the release", "skipped"],
    ],
  );
  const [file] = display("oc-write").files;
  assert.deepEqual(
    [file.path, file.before, file.after],
    ["CHANGELOG.md", "", "# Changelog\n\n- Guard a missing user in sign in.\n"],
  );
  assert.equal(steps().get("oc-write").call.title, "Wrote `CHANGELOG.md`");
  assert.equal(display("oc-bash").terminal.output, " M CHANGELOG.md\n");
  assert.equal(steps().get("oc-glob").call.title, "Found `docs/**/*.md`");
  assert.deepEqual(display("oc-agent").subagent, {
    label: "Draft the release notes",
    agentName: "general",
    status: "complete",
    result: "Notes drafted for 1.2.",
  });
});

test("harness: Codex's exit code, apply_patch across files and file changes", async () => {
  const { display, steps } = await played("codex");
  const { terminal } = display("cx-bash");
  assert.equal(terminal.exitCode, 1);
  assert.equal(terminal.status, "error");
  assert.match(terminal.output, /1 failing/);

  const files = display("cx-patch").files;
  assert.deepEqual(
    files.map(({ path, status }) => [path, status]),
    [
      ["src/sign-in.ts", "modified"],
      ["src/errors.ts", "added"],
    ],
  );
  assert.equal(files[0].before, "  return session.create(user);");
  assert.equal(files[0].after, '  if (!user) throw new Error("No user");\n  return session.create(user);');
  assert.equal(steps().get("cx-patch").call.title, "Edited 2 files");

  assert.equal(display("cx-change-1").kind, "row");
  assert.equal(steps().get("cx-change-1").call.title, "Edited `src/sign-in.ts`");
  assert.equal(steps().get("cx-change-2").call.title, "Created `src/errors.ts`");
  assert.equal(display("cx-change-1").detail, undefined);
  assert.equal(steps().get("cx-search").call.title, "Searched the web for `Error subclass instanceof`");
});

test("harness: an edit's Diff updates as its input streams", async () => {
  const run = replay();
  await run.start();
  const chunks = recordedStream("claude-code");
  const start = chunks.findIndex((chunk) => chunk.toolCallId === "cc-edit");
  run.push(...chunks.slice(0, start + 1));
  const afters = [];
  for (const chunk of chunks.slice(start + 1)) {
    run.push(chunk);
    if (chunk.type === "tool-output-available" && chunk.toolCallId === "cc-edit") break;
    await waitFor(() => run.steps().has("cc-edit"));
    // Each delta's partial input parses to a longer `new_string`, or none yet.
    await new Promise((resolve) => setImmediate(resolve));
    const shown = run.display("cc-edit");
    afters.push([shown.files?.[0]?.after.length ?? 0, shown.files?.[0]?.streaming ?? true]);
  }
  const lengths = afters.map(([length]) => length);
  assert.ok(lengths.length >= 3, "a Diff for each chunk");
  assert.deepEqual(
    lengths,
    [...lengths].sort((a, b) => a - b),
    "the Diff only grows",
  );
  assert.ok(lengths.at(-1) > 0);
  assert.equal(afters.at(-2)[1], true, "streaming while the input does");
  assert.equal(afters.at(-1)[1], false);
});

const ready = (name, input, extra = {}) => ({
  status: "complete",
  call: { toolCallId: `x-${name}`, name, dynamic: false, input: { state: "ready", value: input }, ...extra },
});

test("harness: an input a preset can't read falls back to Tool", () => {
  const preset = harnessTools();
  const actions = {};
  const shown = (name, input) =>
    toolDisplay(rendererFor(preset, { name, dynamic: false }), ready(name, input), actions);
  assert.equal(shown("bash", { script: "npm test" }).kind, "tool");
  assert.equal(shown("TodoWrite", { items: [] }).kind, "tool");
  assert.equal(shown("askUserQuestions", { prompt: "Ship?" }).kind, "tool");
  assert.deepEqual(shown("edit", { path: "src/a.ts" }), { kind: "tool", files: undefined, output: false });
  assert.equal(shown("bash", { command: "ls" }).kind, "terminal");
  const asking = ready(
    "Agent",
    { description: "Review" },
    { approval: { approvalId: "a", generation: 0, state: "requested" } },
  );
  assert.equal(
    toolDisplay(rendererFor(preset, asking.call), asking, actions).kind,
    "tool",
    "Tool asks for approval",
  );
  for (const [name, input] of [
    ["askUserQuestions", { questions: [{ id: "q", question: "Ship?" }] }],
    ["TodoWrite", { todos: [] }],
    ["Agent", { description: "Review" }],
  ]) {
    const failed = ready(name, input, { outcome: "error" });
    assert.equal(
      toolDisplay(rendererFor(preset, failed.call), failed, actions).kind,
      "tool",
      `${name} shows its error`,
    );
  }
});

test("harness: the agent's native name picks the preset when the harness's name differs", () => {
  const part = fromUIMessagePart(
    {
      type: "dynamic-tool",
      toolName: "run_terminal_cmd",
      toolCallId: "n1",
      state: "input-available",
      input: { command: "ls" },
      callProviderMetadata: { acp: { nativeToolName: "bash" } },
    },
    { messageId: "m", index: 0 },
  );
  assert.equal(part.step.call.nativeName, "bash");
  const renderer = rendererFor(harnessTools(), part.step.call);
  assert.equal(toolDisplay(renderer, part.step, {}).kind, "terminal");
  const same = fromUIMessagePart(
    {
      type: "tool-bash",
      toolCallId: "n2",
      state: "input-available",
      input: { command: "ls" },
      callProviderMetadata: { "claude-code": { nativeToolName: "bash" } },
    },
    { messageId: "m", index: 1 },
  );
  assert.equal(same.step.call.nativeName, undefined, "a native name equal to the harness's isn't kept");
});

test("harness: no preset offers Always allow", () => {
  const { tools, dynamic } = harnessTools();
  for (const [name, renderer] of [...Object.entries(tools), ...Object.entries(dynamic)]) {
    assert.equal(renderer.always, undefined, name);
  }
});

test("harness: a Question answers through addToolOutput, and Skip declines", async () => {
  const run = await played("claude-code");
  await run.display("cc-ask").question.onSubmit({ ship: "yes" });
  assert.deepEqual(run.answered, [
    {
      tool: "askUserQuestions",
      toolCallId: "cc-ask",
      output: { action: "answered", answers: { ship: { optionIds: ["yes"] } } },
    },
  ]);
  await waitFor(() => run.display("cc-ask").question.submitted !== undefined);
  const { question } = run.display("cc-ask");
  assert.deepEqual(question.submitted, { ship: "yes" });
  assert.equal(question.onSubmit, undefined, "answered once");

  const skipped = await played("claude-code");
  await skipped.display("cc-ask").question.onSkip();
  assert.deepEqual(skipped.answered.at(-1).output, { action: "declined" });
  await waitFor(() => skipped.display("cc-ask").question.submitted !== undefined);
  assert.deepEqual(skipped.display("cc-ask").question.submitted, {}, "reads Skipped");
});

test("harness: a todo that isn't done doesn't read as done", () => {
  const todos = ["incomplete", "not_done", "undone", "done"].map((status, id) => ({
    id: String(id),
    content: status,
    status,
  }));
  const step = ready("todowrite", { todos });
  const { plan } = toolDisplay(rendererFor(harnessTools(), step.call), step, {});
  assert.deepEqual(
    plan.items.map((item) => item.status),
    ["pending", "pending", "pending", "complete"],
  );
});

test("harness: a question asking for a secret stays a Tool", () => {
  const input = { questions: [{ id: "tok", question: "API token?", allowFreeForm: { secret: true } }] };
  const step = ready("askUserQuestions", input);
  assert.equal(toolDisplay(rendererFor(harnessTools(), step.call), step, {}).kind, "tool");
});

test("harness: a Codex patch ending in a newline adds no line", () => {
  const step = ready("apply_patch", "*** Begin Patch\n*** Update File: a.ts\n-x\n+y\n*** End Patch\n");
  const [file] = toolDisplay(rendererFor(harnessTools(), step.call), step, {}).files;
  assert.deepEqual([file.before, file.after], ["x", "y"]);
});

test("harness: a question with options and free text answers both", () => {
  const preset = harnessTools();
  const input = {
    allowPartialAnswers: true,
    questions: [
      {
        id: "db",
        question: "Which database?",
        options: [{ id: "pg", label: "Postgres" }],
        allowFreeForm: true,
      },
      { id: "name", question: "Name it?" },
    ],
  };
  const answered = [];
  const actions = { answer: async (_id, output) => answered.push(output) };
  const step = {
    status: "awaiting-input",
    call: {
      toolCallId: "q",
      name: "askUserQuestions",
      dynamic: false,
      input: { state: "ready", value: input },
    },
  };
  const { question } = toolDisplay(rendererFor(preset, step.call), step, actions);
  assert.deepEqual(
    question.questions.map(({ id, kind, required }) => [id, kind, required]),
    [
      ["db", "single", false],
      ["db:other", "text", undefined],
      ["name", "text", false],
    ],
  );
  question.onSubmit({ "db:other": "SQLite" });
  assert.deepEqual(answered, [
    { action: "partially-answered", answers: { db: { optionIds: [], freeform: "SQLite" } } },
  ]);
});

test("harness: a subagent's preliminary UIMessage output shows as its own parts", async () => {
  const run = replay();
  await run.start();
  const nested = (parts) => ({ id: "sub", role: "assistant", parts });
  run.push(
    { type: "start", messageId: "p1" },
    {
      type: "tool-input-available",
      toolCallId: "sa",
      toolName: "Agent",
      input: { description: "Look around" },
    },
    {
      type: "tool-output-available",
      toolCallId: "sa",
      preliminary: true,
      output: nested([
        { type: "text", text: "Listing files.", state: "done" },
        { type: "tool-bash", toolCallId: "sa-ls", state: "input-available", input: { command: "ls" } },
        {
          type: "tool-read",
          toolCallId: "sa-read",
          state: "output-available",
          input: { file_path: "a.ts" },
          output: "",
        },
      ]),
    },
  );
  await waitFor(() => run.steps().has("sa") && run.display("sa").parts.length === 3);
  const shown = run.display("sa");
  assert.equal(shown.kind, "subagent");
  assert.equal(shown.subagent.status, "running");
  assert.equal(shown.subagent.result, undefined);
  assert.deepEqual(
    shown.parts.map((part) => (part.type === "step" ? part.step.call.name : part.type)),
    ["text", "bash", "read"],
  );
  assert.equal(shown.parts[2].step.call.title, "Read `a.ts`", "nested steps take the chat's titles");
  run.close();
});

test("harness: renderer sets holding a preset are known, so branches stay off by default", () => {
  const { tools, dynamic } = harnessTools();
  assert.equal(fromHarness(tools), true);
  assert.equal(fromHarness({ ...tools, run_tests: {} }), true);
  assert.equal(fromHarness(undefined, dynamic), true);
  assert.equal(fromHarness({ run_tests: {} }, undefined), false);
  assert.equal(fromHarness(), false);
});
