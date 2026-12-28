import assert from "node:assert/strict";
import { test } from "node:test";
import { answerText, applyAnswer, missingAnswers, questionPrimitive } from "@kind-ui/agent-ui/core";

const env = {
  id: "env",
  prompt: "Where should it deploy?",
  kind: "single",
  required: true,
  options: [
    { value: "staging", label: "Staging" },
    { value: "prod", label: "Production" },
  ],
};
const checks = {
  id: "checks",
  prompt: "Which checks should run first?",
  kind: "multiple",
  options: [
    { value: "unit", label: "Unit tests" },
    { value: "e2e", label: "End-to-end tests" },
  ],
};
const notes = { id: "notes", prompt: "Anything else?", kind: "text", required: true };
const questions = [env, checks, notes];

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const tick = () => new Promise((resolve) => setTimeout(resolve));

const setup = (extra = {}) => {
  const calls = [];
  const replies = [];
  const answer = (action) => (answers, details) => {
    calls.push({ action, answers, details });
    const reply = deferred();
    replies.push(reply);
    return reply.promise;
  };
  const options = { questions, onSubmit: answer("submit"), onSkip: answer("skip"), ...extra };
  const question = questionPrimitive(options);
  return { question, calls, replies, set: (more) => question.setOptions({ ...options, ...more }) };
};

test("missingAnswers lists required questions with no value, no choices or blank text", () => {
  assert.deepEqual(missingAnswers(questions, {}), ["env", "notes"]);
  assert.deepEqual(missingAnswers(questions, { env: "prod", notes: "  " }), ["notes"]);
  assert.deepEqual(missingAnswers([{ ...checks, required: true }], { checks: [] }), ["checks"]);
  assert.deepEqual(missingAnswers(questions, { env: "prod", notes: "Ship it" }), []);
});

test("applyAnswer replaces a single choice, toggles a multiple one and ignores unknown options", () => {
  assert.deepEqual(applyAnswer(env, { env: "staging" }, "prod"), { env: "prod" });
  assert.deepEqual(applyAnswer(checks, {}, "unit"), { checks: ["unit"] });
  assert.deepEqual(applyAnswer(checks, { checks: ["unit", "e2e"] }, "unit"), { checks: ["e2e"] });
  const answers = { env: "prod" };
  assert.equal(applyAnswer(env, answers, "dev"), answers);
  assert.deepEqual(applyAnswer(notes, {}, "Hi"), { notes: "Hi" });
});

test("answerText reads options by label in their order, and trims text", () => {
  assert.equal(answerText(checks, ["e2e", "unit"]), "Unit tests, End-to-end tests");
  assert.equal(answerText(env, "prod"), "Production");
  assert.equal(answerText(notes, "  Ship it "), "Ship it");
  assert.equal(answerText(notes, " "), undefined);
});

test("resolved choices retain custom text beside known option labels", () => {
  const { question } = setup({
    submitted: { env: "Preview cluster", checks: ["Load test", "unit"] },
  });
  assert.deepEqual(
    question.api
      .summaryState(question.get())
      .items.slice(0, 2)
      .map(({ answer }) => answer),
    ["Preview cluster", "Unit tests, Load test"],
  );
});

test("an attachment-only resolved answer is shown under its own question", () => {
  const { question } = setup({
    questions: [env, { id: "notify", prompt: "Notify?", kind: "boolean" }],
    submitted: {},
    submittedAttachments: { env: [{ name: "deployment.txt" }] },
  });
  const summary = question.api.summaryState(question.get());
  assert.equal(summary.outcome, "Answered");
  assert.deepEqual(summary.items[0].attachments, [{ name: "deployment.txt" }]);
  assert.equal(summary.items[1].attachments, undefined);
  assert.equal(summary.items[1].answer, undefined);
});

test("submit is offered only once every required question has an answer", () => {
  const { question, calls } = setup();
  assert.equal(question.api.submit, undefined);
  assert.equal(question.api.select("env", "prod"), true);
  assert.equal(question.api.setText("notes", "Ship it"), true);
  assert.equal(typeof question.api.submit, "function");
  question.api.submit();
  assert.deepEqual(calls[0].answers, { env: "prod", notes: "Ship it" });
});

test("select refuses choices disabled explicitly or by a reason", () => {
  const { question } = setup({
    questions: [
      { ...env, options: [{ ...env.options[0], disabled: true }, env.options[1]] },
      {
        ...checks,
        options: [
          { ...checks.options[0], disabled: false, disabledReason: "Not installed" },
          checks.options[1],
        ],
      },
    ],
  });
  const { api } = question;
  assert.equal(api.choicesState("checks", question.get()).options[0].disabled, true);
  assert.equal(api.select("env", "staging"), false);
  assert.equal(api.select("checks", "unit"), false);
  const digit = Object.assign(new Event("keydown", { cancelable: true }), { key: "1" });
  api.pickDigit("env", digit);
  assert.equal(digit.defaultPrevented, false);
  assert.deepEqual(api.getValue(), {});
  assert.equal(api.submit, undefined);
  assert.equal(api.select("env", "prod"), true);
  assert.equal(api.select("checks", "e2e"), true);
  assert.deepEqual(api.getValue(), { env: "prod", checks: ["e2e"] });
});

test("an existing answer still counts after its choice is disabled", () => {
  const { question, set } = setup({
    questions: [env, checks],
    defaultValue: { env: "prod", checks: ["unit"] },
  });
  set({
    questions: [
      { ...env, options: [env.options[0], { ...env.options[1], disabled: true }] },
      { ...checks, options: [{ ...checks.options[0], disabledReason: "Not installed" }, checks.options[1]] },
    ],
  });
  const { api } = question;
  assert.equal(typeof api.submit, "function");
  assert.equal(api.select("checks", "unit"), false);
  assert.equal(api.select("checks", "e2e"), true);
  assert.deepEqual(api.getValue(), { env: "prod", checks: ["unit", "e2e"] });
  assert.equal(api.select("env", "staging"), true);
  assert.equal(api.select("env", "prod"), false);
  assert.deepEqual(api.getValue(), { env: "staging", checks: ["unit", "e2e"] });
});

test("step navigation validates the current question and preserves answers going back", () => {
  const { question, calls } = setup({ stepByStep: true });
  const { api } = question;
  api.pressPrimary();
  assert.equal(question.get().step, 0);
  api.select("env", "prod");
  api.pressPrimary();
  assert.equal(question.get().step, 1);
  api.select("checks", "e2e");
  api.previous();
  assert.equal(question.get().step, 0);
  api.pressPrimary();
  assert.deepEqual(api.getValue(), { env: "prod", checks: ["e2e"] });
  api.pressPrimary();
  assert.equal(question.get().step, 2);
  api.pressPrimary();
  assert.equal(calls.length, 0);
  api.setText("notes", "Ship it");
  api.pressPrimary();
  api.previous();
  assert.equal(question.get().step, 2);
  assert.deepEqual(calls[0].answers, { env: "prod", checks: ["e2e"], notes: "Ship it" });
});

test("a new set of questions starts at the first step", () => {
  const { question, set } = setup({ stepByStep: true, defaultValue: { env: "prod" } });
  question.api.pressPrimary();
  assert.equal(question.get().step, 1);
  set({ questions: [notes, checks] });
  assert.equal(question.get().step, 0);
});

test("Submit returns to the first earlier question invalidated by controlled answers", () => {
  const { question, calls, set } = setup({
    stepByStep: true,
    value: { env: "prod", notes: "Ship it" },
  });
  question.api.pressPrimary();
  question.api.pressPrimary();
  assert.equal(question.get().step, 2);

  set({ value: { notes: "Ship it" } });
  question.api.pressPrimary();
  assert.equal(question.get().step, 0);
  assert.equal(calls.length, 0);

  set({ value: { env: "staging", notes: "Ship it" } });
  question.api.pressPrimary();
  question.api.pressPrimary();
  question.api.pressPrimary();
  assert.deepEqual(calls[0]?.answers, { env: "staging", notes: "Ship it" });
});

test("bare digits choose only from the active question, without toggling on repeat", () => {
  const { question } = setup({ stepByStep: true });
  const digit = (id, key, extra = {}) => {
    const event = Object.assign(new Event("keydown", { cancelable: true }), { key }, extra);
    question.api.pickDigit(id, event);
    return event.defaultPrevented;
  };
  assert.equal(digit("checks", "1"), false);
  assert.equal(digit("env", "2", { shiftKey: true }), false);
  assert.equal(digit("env", "3"), false);
  assert.equal(digit("env", "2"), true);
  assert.deepEqual(question.api.getValue(), { env: "prod" });
  question.api.pressPrimary();
  assert.equal(digit("checks", "1"), true);
  assert.equal(digit("checks", "1", { repeat: true }), true);
  assert.deepEqual(question.api.getValue(), { env: "prod", checks: ["unit"] });
});

test("select and setText refuse unknown questions, options and the wrong kind", () => {
  const { question } = setup();
  assert.equal(question.api.select("region", "eu"), false);
  assert.equal(question.api.select("env", "dev"), false);
  assert.equal(question.api.select("notes", "prod"), false);
  assert.equal(question.api.setText("env", "prod"), false);
  assert.equal(question.api.select("checks", "unit"), true);
  assert.equal(question.api.select("checks", "e2e"), true);
  assert.equal(question.api.select("checks", "unit"), true);
  assert.deepEqual(question.get().value, { checks: ["e2e"] });
});

test("a second press while one is pending calls nothing, Skip included", () => {
  const { question, calls } = setup({ defaultValue: { env: "prod", notes: "Ship it" } });
  question.api.press("submit");
  question.api.press("skip");
  question.api.press("submit");
  assert.equal(calls.length, 1);
  assert.equal(question.get().pending, true);
  assert.equal(question.get().pressed, "submit");
  assert.equal(question.api.skip, undefined);
  assert.equal(question.api.select("env", "staging"), false);
});

test("a rejection unlocks the form, shows the error and keeps every answer", async () => {
  const { question, replies } = setup({ defaultValue: { env: "prod", notes: "Ship it" } });
  question.api.press("submit");
  replies[0].reject(new Error("offline"));
  await tick();
  assert.equal(question.get().pending, false);
  assert.equal(question.get().failed, true);
  assert.deepEqual(question.get().value, { env: "prod", notes: "Ship it" });
  assert.equal(typeof question.api.submit, "function");
});

test("a resolved submission stays locked until the host passes submitted", async () => {
  const { question, replies, set } = setup({ defaultValue: { env: "prod", notes: "Ship it" } });
  question.api.press("submit");
  replies[0].resolve();
  await tick();
  assert.equal(question.get().sent, true);
  assert.equal(question.api.submit, undefined);
  set({ submitted: { env: "prod", notes: "Ship it" } });
  assert.equal(question.get().sent, false);
  assert.equal(question.get().pressed, undefined);
  assert.deepEqual(question.api.summaryState(question.get()).items, [
    { id: "env", prompt: "Where should it deploy?", answer: "Production" },
    { id: "checks", prompt: "Which checks should run first?", answer: undefined },
    { id: "notes", prompt: "Anything else?", answer: "Ship it" },
  ]);
  assert.equal(question.api.summaryState(question.get()).outcome, "Answered");
});

test("a late result for replaced questions changes nothing", async () => {
  const { question, replies, set } = setup({ defaultValue: { env: "prod", notes: "Ship it" } });
  question.api.press("submit");
  set({ questions: [env] });
  replies[0].reject(new Error("late"));
  await tick();
  assert.equal(question.get().pending, false);
  assert.equal(question.get().failed, false);
});

test("a controlled value follows the host, and a person's change goes through onValueChange", () => {
  const changes = [];
  const { question, set } = setup({
    value: {},
    onValueChange: (value, details) => changes.push({ value, reason: details.reason }),
  });
  question.api.select("env", "prod");
  assert.deepEqual(changes, [{ value: { env: "prod" }, reason: "imperative" }]);
  assert.deepEqual(question.get().value, {});
  set({ value: { env: "staging" }, onValueChange: () => {} });
  assert.deepEqual(question.get().value, { env: "staging" });
});

test("value and defaultValue are mutually exclusive", () => {
  assert.throws(() => questionPrimitive({ questions, value: {}, defaultValue: {} }), TypeError);
});

test("a question id like constructor reads only the answers' own keys", () => {
  const odd = { id: "constructor", prompt: "Why?", kind: "text", required: true };
  assert.deepEqual(missingAnswers([odd], {}), ["constructor"]);
  const question = questionPrimitive({ questions: [odd], onSubmit: () => {} });
  assert.equal(question.api.submit, undefined);
  assert.equal(question.api.select("toString", "x"), false);
  assert.equal(question.api.setText("constructor", "Because"), true);
  assert.equal(typeof question.api.submit, "function");
});

test("new questions drop the answers to the ones that left", () => {
  const { question, set } = setup();
  question.api.select("env", "prod");
  question.api.setText("notes", "Ship it");
  set({ questions: [notes] });
  assert.deepEqual(question.get().value, { notes: "Ship it" });
});

test("setValue is refused while the form is locked", () => {
  const { question } = setup({ defaultValue: { env: "prod", notes: "Ship it" } });
  question.api.press("submit");
  assert.equal(question.api.setValue({ env: "staging" }), false);
  assert.deepEqual(question.get().value, { env: "prod", notes: "Ship it" });
});

test("a recorded value that is no longer an option has no answer text", () => {
  assert.equal(answerText(env, "dev"), undefined);
});

const key = { id: "key", prompt: "API key", kind: "secret", required: true };
const seats = { id: "seats", prompt: "Seats", kind: "number", integer: true, min: 1, max: 9 };
const email = { id: "email", prompt: "Email", kind: "text", format: "email" };
const notify = { id: "notify", prompt: "Notify?", kind: "boolean" };

test("a secret never enters the value, the state or onValueChange, and an agent can't type one", () => {
  const changes = [];
  const question = questionPrimitive({
    questions: [key, email],
    defaultValue: { key: "sk-leaked", email: "a@b.co" },
    onValueChange: (value) => changes.push(value),
    onSubmit: () => {},
  });
  assert.deepEqual(question.api.getValue(), { email: "a@b.co" });
  assert.equal(question.api.setText("key", "sk-agent"), false);
  assert.equal(question.api.setValue({ key: "sk-agent", email: "c@d.co" }), true);
  assert.deepEqual(question.api.getValue(), { email: "c@d.co" });
  assert.deepEqual(changes, [{ email: "c@d.co" }]);
  assert.doesNotMatch(JSON.stringify(question.get()), /sk-/);
  // Required and empty, so Submit waits for a person to type it.
  assert.equal(question.api.submit, undefined);
});

test("typed answers are checked before Submit, and say why they don't fit", () => {
  const question = questionPrimitive({ questions: [seats, email, notify], onSubmit: () => {} });
  const error = (id) => question.api.errorText(id, question.get());
  question.api.setText("seats", "12");
  question.api.setText("email", "me@");
  assert.equal(error("seats"), "Enter a whole number from 1 to 9");
  assert.equal(error("email"), "Enter an email address");
  assert.equal(question.api.submit, undefined);
  assert.equal(question.api.setText("notify", "maybe"), false);
  question.api.setText("seats", "4");
  question.api.setText("email", "me@example.com");
  question.api.setText("notify", "true");
  assert.equal(error("seats"), undefined);
  assert.equal(typeof question.api.submit, "function");
  assert.deepEqual(answerText(notify, undefined), "No");
  assert.deepEqual(answerText(key, "sk-anything"), "Provided");
});

test("cancel is offered only with onCancel, and gets the answers so far without a secret", async () => {
  assert.equal(questionPrimitive({ questions: [email] }).api.cancel, undefined);
  const calls = [];
  const question = questionPrimitive({
    questions: [key, email],
    defaultValue: { email: "a@b.co" },
    onCancel: (answers, details) => calls.push({ answers, source: details.source }),
  });
  question.api.cancel();
  await tick();
  assert.deepEqual(calls, [{ answers: { email: "a@b.co" }, source: "programmatic" }]);
  assert.equal(question.get().pressed, "cancel");
});

test("Submit sends an untouched yes-or-no answer as false, and lengths count the text as typed", async () => {
  const calls = [];
  const question = questionPrimitive({
    questions: [notify, { id: "code", prompt: "Code", kind: "text", max: 4 }],
    onSubmit: (answers) => calls.push(answers),
  });
  question.api.setText("code", "abcd ");
  assert.equal(question.api.errorText("code", question.get()), "Use at most 4 characters");
  question.api.setText("code", "abcd");
  question.api.submit();
  await tick();
  assert.deepEqual(calls, [{ code: "abcd", notify: "false" }]);
});

test("a controlled step moves only when the host passes it back", () => {
  const steps = [];
  const { question, set } = setup({
    stepByStep: true,
    step: 0,
    defaultValue: { env: "prod" },
    onStepChange: (step, details) => steps.push([step, details.reason]),
  });
  question.api.pressPrimary();
  assert.deepEqual(steps, [[1, "next-press"]]);
  assert.equal(question.get().step, 0);
  set({ step: 1 });
  assert.equal(question.get().step, 1);
});

test("a disabled step-by-step form still moves between questions but never submits", () => {
  const { question, calls } = setup({ stepByStep: true, disabled: true });
  question.api.pressPrimary();
  assert.equal(question.get().step, 1);
  question.api.pressPrimary();
  question.api.pressPrimary();
  assert.equal(question.get().step, 2);
  assert.deepEqual(calls, []);
  question.api.previous();
  assert.equal(question.get().step, 1);
});

test("a disabled question takes no answer, and the chosen option's preview shows", () => {
  const preview = {
    ...env,
    options: [{ ...env.options[0], preview: "deploy --env staging" }, env.options[1]],
  };
  const { question, set } = setup({ questions: [preview], disabled: true });
  question.api.select("env", "staging");
  assert.deepEqual(question.api.getValue(), {});
  set({ questions: [preview], disabled: false });
  question.api.select("env", "staging");
  assert.equal(question.api.previewState("env", question.get()).text, "deploy --env staging");
  question.api.select("env", "prod");
  assert.equal(question.api.previewState("env", question.get()).text, "");
});
