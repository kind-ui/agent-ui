import assert from "node:assert/strict";
import { test } from "node:test";
import claudeIcon from "@iconify-icons/logos/claude-icon";
import geminiIcon from "@iconify-icons/logos/google-gemini-icon";
import grokIcon from "@iconify-icons/logos/grok-icon";
import microsoftIcon from "@iconify-icons/logos/microsoft-icon";
import mistralIcon from "@iconify-icons/logos/mistral-ai-icon";
import openaiIcon from "@iconify-icons/logos/openai-icon";
import {
  MODEL_MARKS,
  modelControlPrimitive,
  modelEffort,
  modelFamily,
  modelIcon,
  settingsMenuPrimitive,
  svgIconBody,
} from "@kind-ui/agent-ui/core";

const levels = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];
const models = [
  { id: "big", name: "Big" },
  { id: "small", name: "Small", efforts: ["low", "medium"] },
];

test("modelFamily resolves provider-qualified and case-insensitive slugs", () => {
  assert.equal(modelFamily("anthropic/CLAUDE-opus-5.5"), "claude");
  assert.equal(modelFamily("openai/codex-mini"), "gpt");
  assert.equal(modelFamily("vendor/custom-model"), undefined);
});

test("locked settings keep their value and refuse changes with the host's reason", () => {
  const options = {
    defaultValues: { fast: true, format: "short" },
    settings: [
      { type: "toggle", id: "fast", label: "Fast mode", lockedReason: "Required by policy" },
      {
        type: "choice",
        id: "format",
        label: "Format",
        lockedReason: "Fixed for this turn",
        options: [
          { value: "short", label: "Short", disabled: true },
          { value: "long", label: "Long" },
        ],
      },
    ],
    onValuesChange: () => assert.fail("locked settings must not dispatch a change"),
  };
  const instance = settingsMenuPrimitive(options);
  assert.throws(() => instance.api.toggle("fast"), /Required by policy/);
  assert.throws(() => instance.api.setValue("format", "long"), /Fixed for this turn/);
  assert.equal(instance.api.setValues({ fast: false, format: "long" }), false);
  assert.equal(instance.api.setValues({ fast: true, format: "short" }), true);
  assert.deepEqual(instance.api.getValues(), { fast: true, format: "short" });
  assert.equal(instance.api.contentState(instance.get()).rows[1].value, "short");
  assert.ok(
    instance.api.contentState(instance.get()).rows[1].groups[0].options.every((option) => option.disabled),
  );
  instance.destroy();
});

test("Model Control refuses each built-in lock and keeps its trigger name", () => {
  const instance = modelControlPrimitive({
    models,
    levels,
    contextWindows: [
      { value: "short", label: "Short" },
      { value: "long", label: "Long" },
    ],
    defaultModel: "big",
    defaultEffort: "high",
    defaultContextWindow: "short",
    lockedRows: { model: "Policy model", effort: "Turn effort", "context-window": "Plan limit" },
  });
  assert.throws(() => instance.api.setModel("small"), /Policy model/);
  assert.throws(() => instance.api.setEffort("low"), /Turn effort/);
  assert.throws(() => instance.api.setContextWindow("long"), /Plan limit/);
  assert.equal(instance.api.name(instance.get()), "Model, Big, High effort");
  instance.destroy();
});

test("the trigger describes a host-supplied effort label without adding a selectable level", () => {
  const options = {
    models,
    levels,
    defaultModel: "big",
    effort: "prompt",
    effortDisplayLabel: "Prompt override",
    lockedRows: { effort: "Fixed for this turn" },
  };
  const instance = modelControlPrimitive(options);
  const trigger = instance.api.triggerState(instance.get());
  assert.equal(trigger["aria-label"], "Model, Big, Prompt override effort");
  assert.equal(trigger.effort?.label, "Prompt override");
  const effort = instance.api.getSettings().find((row) => row.id === "effort");
  assert.ok(effort.options.every((option) => option.value !== "prompt"));
  instance.destroy();
});

test("Model Control opens a requested choice row, and keeps a controlled choice until the host updates it", () => {
  const changes = [];
  const options = {
    models,
    levels,
    defaultOpen: true,
    openRow: "effort",
    onOpenRowChange: (row, details) => changes.push([row, details.reason]),
  };
  const instance = modelControlPrimitive(options);
  assert.equal(instance.api.getOpenRow(), "effort");
  assert.equal(instance.api.setOpenRow("missing"), false);
  assert.equal(instance.api.setOpenRow("model"), true);
  assert.deepEqual(changes, [["model", "imperative"]]);
  assert.equal(instance.api.getOpenRow(), "effort");
  instance.setOptions({ ...options, openRow: "model" });
  assert.equal(instance.api.getOpenRow(), "model");
  instance.api.setOpen(false);
  assert.equal(instance.api.getOpenRow(), null);
  instance.destroy();
});

test("Model Control starts in a default row and clears it when the menu closes", () => {
  const instance = modelControlPrimitive({ models, levels, defaultOpenRow: "effort" });
  assert.equal(instance.api.getOpenRow(), null);
  instance.api.setOpen(true);
  assert.equal(instance.api.getOpenRow(), "effort");
  instance.api.setOpen(false);
  instance.api.setOpen(true);
  assert.equal(instance.api.getOpenRow(), null);
  instance.destroy();
});

test("fan-out changes only the selected model's settings and can return to a single target", () => {
  const targets = [
    { model: "big", effort: "high" },
    {
      model: "small",
      effort: "medium",
      settings: [{ type: "toggle", id: "fast", label: "Fast mode" }],
    },
  ];
  const changes = [];
  const instance = modelControlPrimitive({
    models,
    levels,
    multiple: targets,
    onMultipleChange: (value) => changes.push(value),
  });
  const rows = instance.api.getSettings();
  const effort = rows.find((row) => row.label === "Effort: Small");
  const fast = rows.find((row) => row.label === "Fast mode: Small");
  assert.equal(instance.api.setValue(effort.id, "high"), false);
  assert.equal(instance.api.setValue(effort.id, "low"), true);
  assert.equal(instance.api.toggle(fast.id, true), true);
  assert.deepEqual(changes, [
    [targets[0], { ...targets[1], effort: "low" }],
    [targets[0], { ...targets[1], values: { fast: true } }],
  ]);
  assert.equal(instance.api.getSettings().find((row) => row.id === effort.id).value, "medium");
  assert.equal(instance.api.run("use-one-model"), true);
  assert.deepEqual(changes[2], [targets[0]]);
  instance.destroy();
});

test("fan-out without a change handler keeps each target read-only", () => {
  const instance = modelControlPrimitive({
    models,
    levels,
    lockedRows: { effort: "" },
    multiple: [
      { model: "big", effort: "high" },
      {
        model: "small",
        effort: "medium",
        settings: [{ type: "toggle", id: "fast", label: "Fast mode" }],
      },
    ],
  });
  const rows = instance.api.getSettings();
  const effort = rows.find((row) => row.label === "Effort: Small");
  const fast = rows.find((row) => row.label === "Fast mode: Small");
  assert.ok(effort.lockedReason);
  assert.ok(fast.lockedReason);
  assert.equal(instance.api.run, undefined);
  instance.destroy();
});

test("setValues groups fan-out edits and keeps their IDs out of shared settings", () => {
  const target = {
    model: "small",
    effort: "medium",
    settings: [{ type: "toggle", id: "fast", label: "Fast mode" }],
  };
  const targetChanges = [];
  const sharedChanges = [];
  const sharedId = 'target:["small","setting","fast"]';
  const instance = modelControlPrimitive({
    models,
    levels,
    multiple: [{ model: "big" }, target],
    settings: [{ type: "toggle", id: sharedId, label: "Shared fast mode" }],
    onMultipleChange: (value) => targetChanges.push(value),
    onValuesChange: (values) => sharedChanges.push(values),
  });
  const rows = instance.api.getSettings();
  const effort = rows.find((row) => row.label === "Effort: Small").id;
  const fast = rows.find((row) => row.label === "Fast mode: Small").id;
  assert.notEqual(fast, sharedId);
  assert.equal(instance.api.setValues({ [effort]: "medium", [sharedId]: true }), true);
  assert.deepEqual(sharedChanges, [{ [sharedId]: true }]);
  assert.equal(instance.api.setValues({ [effort]: "low", [fast]: true }), true);
  assert.deepEqual(targetChanges, [[{ model: "big" }, { ...target, effort: "low", values: { fast: true } }]]);
  instance.destroy();
});

test("the trigger supplies the selected effort label and omits it for a model without effort", () => {
  const instance = modelControlPrimitive({ models, levels, defaultModel: "big", defaultEffort: "low" });
  assert.equal(instance.api.triggerState(instance.get()).effort?.label, "Low");
  instance.destroy();

  const withoutEffort = modelControlPrimitive({
    models: [{ id: "plain", name: "Plain", efforts: [] }],
    defaultModel: "plain",
    levels,
  });
  assert.equal(withoutEffort.api.triggerState(withoutEffort.get()).effort, undefined);
  withoutEffort.destroy();
});

test("Model Control places its general footer before the cost note", () => {
  const props = {
    models: [{ id: "big", name: "Big", cost: "Free" }],
    note: "Set by your organization",
    costNote: "Relative cost",
  };
  const instance = modelControlPrimitive(props);
  assert.deepEqual(instance.api.contentState(instance.get()).notes, [
    "Set by your organization",
    "Relative cost",
  ]);
  instance.setOptions({ ...props, costNote: "" });
  assert.deepEqual(instance.api.contentState(instance.get()).notes, ["Set by your organization"]);
  instance.destroy();
});

test("changing model does not reset a locked effort", () => {
  const options = {
    models,
    levels,
    defaultModel: "big",
    defaultEffort: "high",
    lockedRows: { effort: "Fixed for this turn" },
  };
  const instance = modelControlPrimitive(options);
  assert.equal(instance.api.setModel("small"), true);
  assert.equal(instance.api.getEffort(), "high");
  assert.equal(instance.api.name(instance.get()), "Model, Small, High effort");
  instance.setOptions({ ...options, lockedRows: undefined });
  assert.equal(instance.api.getEffort(), "medium");
  instance.destroy();
});

test("only unlocking effort asks for its fallback", () => {
  const changes = [];
  const options = {
    models,
    levels,
    defaultModel: "small",
    effort: "high",
    lockedRows: { effort: "Fixed for this turn" },
    onEffortChange: (value) => changes.push(value),
  };
  const instance = modelControlPrimitive(options);
  instance.setOptions({ ...options, lockedRows: { ...options.lockedRows, model: "Policy model" } });
  assert.deepEqual(changes, []);
  instance.setOptions({ ...options, lockedRows: { model: "Policy model" } });
  assert.deepEqual(changes, ["medium"]);
  instance.setOptions({ ...options, lockedRows: { model: "Another policy model" } });
  assert.deepEqual(changes, ["medium"]);
  instance.destroy();
});

test("disabled effort and context window options carry their reasons and cannot be chosen", () => {
  const instance = modelControlPrimitive({
    models,
    defaultModel: "big",
    levels: [
      { value: "medium", label: "Medium" },
      { value: "high", label: "High", disabled: true, disabledReason: "Plan limit" },
    ],
    contextWindows: [
      { value: "small", label: "Small" },
      { value: "large", label: "Large", disabled: true, disabledReason: "Admin policy" },
    ],
  });
  assert.equal(instance.api.getEffort(), "medium");
  assert.throws(() => instance.api.setContextWindow?.("large"), /Admin policy/);
  assert.throws(() => instance.api.setEffort?.("high"), /Plan limit/);
  const rows = instance.api.getSettings();
  assert.equal(rows.find((row) => row.id === "effort").options[1].disabledReason, "Plan limit");
  assert.equal(rows.find((row) => row.id === "context-window").options[1].disabledReason, "Admin policy");
  instance.destroy();
});

test("modelEffort keeps a supported level, else falls back to the highest supported at or below it", () => {
  assert.equal(modelEffort(levels, { efforts: undefined }, "high"), "high");
  assert.equal(modelEffort(levels, { efforts: ["low", "medium"] }, "high"), "medium");
  assert.equal(modelEffort(levels, { efforts: ["high"] }, "low"), "high");
  assert.equal(modelEffort(levels, { efforts: [] }, "low"), null);
  assert.equal(modelEffort(levels, undefined, "bogus"), "medium");
  assert.equal(modelEffort([], undefined, "low"), null);
});

test("the host's toggles come first, then Model and Effort, then its choices; unsupported levels are disabled and refused", () => {
  const changes = [];
  const instance = modelControlPrimitive({
    models,
    levels,
    defaultModel: "big",
    defaultEffort: "high",
    settings: [
      { type: "toggle", id: "fast", label: "Fast mode" },
      { type: "choice", id: "context", label: "Context window", options: [{ value: "1m", label: "1M" }] },
    ],
    onEffortChange: (value, details) => changes.push([value, details.reason]),
  });
  const ids = () => instance.api.contentState(instance.get()).rows.map((row) => row.id);
  assert.deepEqual(ids(), ["fast", "model", "effort", "context"]);
  assert.equal(instance.api.name(instance.get()), "Model, Big, High effort");
  instance.api.setModel("small");
  assert.deepEqual(changes, [["medium", "model-change"]]);
  const effort = instance.api.contentState(instance.get()).rows.find((row) => row.id === "effort");
  assert.deepEqual(
    effort.options.map((option) => option.disabled ?? false),
    [false, false, true],
  );
  assert.equal(instance.api.setEffort("high"), false);
  assert.equal(instance.api.setEffort("low"), true);
  assert.equal(instance.api.getEffort(), "low");
  instance.destroy();
});

test("an uncontrolled effort starts on, and follows models to, the level the chosen model uses", () => {
  const changes = [];
  const options = {
    models: [{ id: "small", name: "Small", efforts: ["low", "medium"] }],
    levels,
    defaultModel: "small",
    defaultEffort: "high",
    onEffortChange: (value, details) => changes.push([value, details.reason]),
  };
  const instance = modelControlPrimitive(options);
  assert.equal(instance.get().effort, "medium");
  instance.setOptions({ ...options, models: [{ id: "small", name: "Small", efforts: ["low"] }] });
  assert.deepEqual(changes, [["low", "model-change"]]);
  assert.equal(instance.get().effort, "low");
  instance.destroy();
});

test("a model without effort levels keeps the Effort section dimmed, with no setEffort", () => {
  const instance = modelControlPrimitive({
    models: [{ id: "tiny", name: "Tiny", efforts: [] }],
    levels,
    defaultModel: "tiny",
  });
  assert.deepEqual(
    instance.api.contentState(instance.get()).rows.map((row) => row.id),
    ["model", "effort"],
  );
  const effort = instance.api.contentState(instance.get()).rows[1];
  assert.ok(effort.options.every((option) => option.disabled));
  assert.equal(instance.api.setEffort, undefined);
  assert.equal(instance.api.name(instance.get()), "Model, Tiny");
  instance.destroy();
});

test("setValues keeps Model and Effort out of the host's values, and host settings can't take their ids", () => {
  const changes = [];
  const instance = modelControlPrimitive({
    models,
    levels,
    defaultModel: "big",
    settings: [
      { type: "toggle", id: "fast", label: "Fast" },
      { type: "toggle", id: "model", label: "Clash" },
    ],
    onValuesChange: (values) => changes.push(values),
  });
  assert.deepEqual(
    instance.api.contentState(instance.get()).rows.map((row) => row.id),
    ["fast", "model", "effort"],
  );
  assert.equal(instance.api.setValues({ model: "small", fast: true }), true);
  assert.deepEqual(changes, [{ fast: true }]);
  assert.equal(instance.api.getModel(), "small");
  instance.destroy();
});

test("choosing the level a controlled effort falls back to reports it", () => {
  const changes = [];
  const instance = modelControlPrimitive({
    models,
    levels,
    model: "small",
    effort: "high",
    onEffortChange: (value) => changes.push(value),
  });
  assert.equal(instance.api.getEffort(), "medium");
  assert.equal(instance.api.setEffort("medium"), true);
  assert.deepEqual(changes, ["medium"]);
  instance.destroy();
});

test("models sit in one list with their families' marks, those marked more in a submenu of their own", () => {
  const claude = modelIcon({ id: "claude-opus-5", name: "Claude Opus 5" });
  const options = {
    models: [
      { id: "claude-opus-5", name: "Claude Opus 5", group: "Anthropic" },
      { id: "gpt-6", name: "GPT-6", group: "OpenAI", icon: "/gpt.svg" },
      { id: "local", name: "Local", group: "Ollama" },
      { id: "o4-mini", name: "o4 mini", group: "OpenAI", more: true },
    ],
    defaultModel: "o4-mini",
  };
  const instance = modelControlPrimitive(options);
  const model = () => instance.api.contentState(instance.get()).rows[0];
  assert.deepEqual(
    model().groups.map((group) => [group.label, group.options.map((option) => option.icon)]),
    [[undefined, [claude, "/gpt.svg", undefined]]],
  );
  assert.deepEqual(
    model().more.options.map((option) => [option.value, option.icon]),
    [["o4-mini", modelIcon({ id: "o4-mini", name: "" })]],
  );
  assert.equal(model().value, "o4-mini");
  assert.equal(instance.api.triggerState(instance.get()).model.icon, model().more.options[0].icon);
  instance.setOptions({ ...options, icons: false });
  assert.equal(model().groups[0].options[0].icon, undefined);
  instance.destroy();
});

test("modelIcon reads the model's family from its id, name or group", () => {
  const icon = (id, name = "", group) => modelIcon({ id, name, group });
  assert.equal(icon("anthropic/claude-sonnet-5"), icon("claude"));
  assert.equal(icon("gpt-6.2-sol"), icon("o3"));
  assert.equal(icon("codex-mini"), icon("openai/gpt-oss"));
  assert.equal(icon("gemini-3-pro"), icon("google/gemini-flash"));
  assert.equal(icon("grok-5"), icon("xai/anything"));
  assert.equal(icon("mai-code-2"), icon("x", "MAI Image 1"));
  assert.equal(icon("codestral-latest"), icon("mistral-large"));
  assert.ok(icon("x", "Opus", "Anthropic"));
  for (const id of ["deepseek-r2", "llama-4", "opus", "astral", "boxai", "domain", "gemma-3"])
    assert.equal(icon(id), undefined, id);
  assert.deepEqual(
    ["claude", "gpt-6", "gemini", "grok", "mai-1", "mistral"].map((id) => icon(id)),
    Object.values(MODEL_MARKS),
  );
});

test("the model marks are svg-logos' own", () => {
  const source = [claudeIcon, openaiIcon, geminiIcon, grokIcon, microsoftIcon, mistralIcon];
  assert.deepEqual(
    Object.values(MODEL_MARKS),
    source.map(({ body, width, height }) => ({ width, height, body })),
  );
});

test("svgIconBody prefixes every id an icon declares and each reference to one", () => {
  const body = svgIconBody(MODEL_MARKS.gemini, "p-");
  const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(ids.length > 0 && ids.every((id) => id.startsWith("p-")));
  const references = [...body.matchAll(/url\(#([^)]+)\)/g)].map((match) => match[1]);
  assert.ok(references.length > 0 && references.every((id) => ids.includes(id)));
  assert.equal(svgIconBody(MODEL_MARKS.gpt, "p-"), MODEL_MARKS.gpt.body);
});

test("a context window falls back to the largest the model supports at or below it, and agents choose one", () => {
  const changes = [];
  const options = {
    models: [
      { id: "big", name: "Big", contextWindows: ["200k", "1m"] },
      { id: "small", name: "Small", contextWindows: ["200k"] },
    ],
    contextWindows: [
      { value: "200k", label: "200K" },
      { value: "1m", label: "1M" },
    ],
    defaultModel: "big",
    defaultContextWindow: "1m",
    onContextWindowChange: (value, details) => changes.push([value, details.reason]),
  };
  const instance = modelControlPrimitive(options);
  const row = () =>
    instance.api.contentState(instance.get()).rows.find((each) => each.id === "context-window");
  assert.equal(row().label, "Context window");
  assert.equal(row().value, "1m");
  instance.api.setModel("small");
  assert.deepEqual(changes, [["200k", "model-change"]]);
  assert.deepEqual(
    row().options.map((option) => option.disabled ?? false),
    [false, true],
  );
  assert.equal(instance.api.setContextWindow("1m"), false);
  instance.api.setModel("big");
  assert.equal(instance.api.setContextWindow("1m"), true);
  assert.deepEqual(changes.at(-1), ["1m", "imperative"]);
  instance.setOptions({ ...options, contextWindows: undefined });
  assert.equal(row(), undefined);
  assert.equal(instance.api.setContextWindow, undefined);
  instance.destroy();
});
