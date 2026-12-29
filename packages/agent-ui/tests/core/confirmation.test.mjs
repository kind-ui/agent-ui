import assert from "node:assert/strict";
import { test } from "node:test";
import { confirmationPrimitive } from "@kind-ui/agent-ui/core";
import { withSource } from "@ui-sdk/core/observe";
import { checkServer } from "@ui-sdk/core/testing";

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const request = (state, generation = 1, decision) => ({
  approvalId: "a",
  generation,
  state,
  ...(decision && { decision }),
});

const setup = () => {
  const calls = [];
  const replies = [];
  const answer = (choice) => (decision, details) => {
    calls.push({ choice, decision, details });
    const reply = deferred();
    replies.push(reply);
    return reply.promise;
  };
  const options = { approval: request("requested"), onApprove: answer("approve"), onDeny: answer("deny") };
  const confirmation = confirmationPrimitive(options);
  const set = (approval) => confirmation.setOptions({ ...options, approval });
  return { confirmation, calls, replies, set, state: () => confirmation.get() };
};

const tick = () => new Promise((resolve) => setTimeout(resolve));

test("excess decision options are sorted into the overflow in host order", () => {
  const decisionOptions = Array.from({ length: 6 }, (_, index) => ({
    id: `option-${index}`,
    label: `Option ${index}`,
  }));
  const confirmation = confirmationPrimitive({
    approval: request("requested"),
    decisionOptions,
    maxVisibleOptions: 2,
    onDecision: () => {},
  });
  assert.deepEqual(
    confirmation.get().inlineOptions.map(({ id }) => id),
    ["option-0", "option-1"],
  );
  assert.deepEqual(
    confirmation.api.overflowMenu.getItems().map(({ value }) => value),
    ["option-2", "option-3", "option-4", "option-5"],
  );
  confirmation.destroy();
});

test("a keepsOpen option releases the pending lock without recording a result", async () => {
  const response = deferred();
  const decisions = [];
  const options = {
    approval: request("requested"),
    maxVisibleOptions: 1,
    decisionOptions: [
      { id: "approve", label: "Approve" },
      { id: "inspect", label: "Inspect", keepsOpen: true },
    ],
    onDecision: (decision) => {
      decisions.push(decision);
      return response.promise;
    },
  };
  const confirmation = confirmationPrimitive(options);
  confirmation.api.overflowState(confirmation.get()).menu.onAction("inspect", { source: "keyboard" });
  assert.equal(confirmation.get().pending, true);
  response.resolve();
  await tick();
  assert.deepEqual(decisions, [{ approvalId: "a", generation: 1, optionId: "inspect" }]);
  assert.equal(confirmation.get().sent, false);
  assert.equal(confirmation.get().actionable, true);
  confirmation.setOptions({
    ...options,
    approval: request("responded", 1, { approved: true, optionId: "inspect" }),
  });
  assert.equal(confirmation.get().outcome, "Inspect");
  confirmation.destroy();
});

test("non-final feedback closes even if the host marks the same request submitting", async () => {
  const response = deferred();
  const options = {
    approval: request("requested"),
    decisionOptions: [{ id: "revise", label: "Revise", reason: true, keepsOpen: true }],
    onDecision: () => response.promise,
  };
  const confirmation = confirmationPrimitive(options);
  confirmation.api.pressOption("revise");
  confirmation.api.pressOption("revise");
  confirmation.setOptions({ ...options, approval: request("submitting") });
  response.resolve();
  await tick();
  confirmation.setOptions(options);
  assert.equal(confirmation.get().composingOption, undefined);
  assert.equal(confirmation.get().actionable, true);
  confirmation.destroy();
});

test("a decision locks both choices at once, and a second one calls nothing", () => {
  const { confirmation, calls, state } = setup();
  confirmation.api.approve();
  assert.equal(state().pending, true);
  assert.equal(state().pressed, "approve");
  assert.equal(confirmation.api.approve, undefined);
  assert.equal(confirmation.api.deny, undefined);
  confirmation.api.press("deny");
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].decision, { approvalId: "a", generation: 1 });
});

test("a rejection while the request is current makes it available again", async () => {
  const { confirmation, replies, state } = setup();
  confirmation.api.approve();
  replies[0].reject(new Error("offline"));
  await tick();
  assert.equal(state().pending, false);
  assert.equal(state().pressed, undefined);
  assert.equal(typeof confirmation.api.deny, "function");
});

test("host submitting keeps the lock, and submit-failed releases it", async () => {
  const { confirmation, replies, set, state } = setup();
  confirmation.api.approve();
  set(request("submitting"));
  replies[0].resolve();
  await tick();
  assert.equal(confirmation.api.approve, undefined);
  set(request("submit-failed"));
  assert.equal(state().pending, false);
  assert.equal(typeof confirmation.api.approve, "function");
});

test("a sent decision stays locked until the host reports on it", async () => {
  const { confirmation, replies, set, state } = setup();
  confirmation.api.approve();
  replies[0].resolve();
  await tick();
  assert.equal(state().sent, true);
  assert.equal(confirmation.api.approve, undefined);
  set(request("responded", 1, { approved: true }));
  assert.equal(state().sent, false);
  assert.equal(confirmation.api.approve, undefined);
});

for (const late of ["resolve", "reject"]) {
  test(`a replaced generation drops the lock, and a late ${late} of the old one changes nothing`, async () => {
    const { confirmation, calls, replies, set, state } = setup();
    confirmation.api.approve();
    set(request("requested", 2));
    assert.equal(state().pending, false);
    confirmation.api.deny("Too broad");
    assert.deepEqual(calls[1].decision, { approvalId: "a", generation: 2, reason: "Too broad" });
    replies[0][late](new Error("late"));
    await tick();
    assert.equal(state().pending, true);
    assert.equal(state().sent, false);
    assert.equal(state().pressed, "deny");
  });
}

test("a host that reports back inside the callback leaves no choice marked", () => {
  const options = { approval: request("requested"), onApprove: () => {}, onDeny: () => {} };
  const confirmation = confirmationPrimitive({
    ...options,
    onApprove: () => {
      confirmation.setOptions({ ...options, approval: request("submit-failed") });
      return new Promise(() => {});
    },
  });
  confirmation.api.approve();
  assert.equal(confirmation.get().pressed, undefined);
  assert.equal(typeof confirmation.api.approve, "function");
});

test("a new request empties the reason, and a new generation keeps it", () => {
  const { confirmation, set, state } = setup();
  confirmation.api.deny("Too broad");
  set(request("requested", 2));
  assert.equal(state().reasonText, "Too broad");
  set({ ...request("requested"), approvalId: "b" });
  assert.equal(state().reasonText, "");
});

test("auto approvals render as status with no choices", () => {
  const confirmation = confirmationPrimitive({
    approval: request("auto", 1, { approved: true }),
    onApprove: () => {},
    onDeny: () => {},
  });
  assert.equal(confirmation.api.approve, undefined);
  assert.equal(confirmation.get().outcome, "Approved automatically");
});

test("an automatic approval without a decision has no outcome to show", () => {
  const confirmation = confirmationPrimitive({ approval: request("auto") });
  assert.equal(confirmation.get().outcome, undefined);
});

test("with reason, a person's Deny opens the box first, and Cancel closes it without deciding", () => {
  const calls = [];
  const confirmation = confirmationPrimitive({
    approval: request("requested"),
    reason: true,
    onApprove: () => {},
    onDeny: (decision) => calls.push(decision),
  });
  confirmation.api.press("deny");
  assert.equal(confirmation.get().composing, true);
  assert.equal(calls.length, 0);
  confirmation.api.cancelReason();
  assert.equal(confirmation.get().composing, false);
  confirmation.api.press("deny");
  confirmation.api.press("deny");
  assert.deepEqual(calls, [{ approvalId: "a", generation: 1 }]);
});

test("an agent's deny decides at once without opening the box", () => {
  const calls = [];
  const confirmation = confirmationPrimitive({
    approval: request("requested"),
    reason: true,
    onDeny: (decision) => calls.push(decision),
  });
  confirmation.api.deny("Too broad");
  assert.equal(confirmation.get().composing, false);
  assert.deepEqual(calls, [{ approvalId: "a", generation: 1, reason: "Too broad" }]);
});

test("Always allow sends always and its scope, and isn't offered for a danger request", () => {
  const calls = [];
  const options = {
    approval: request("requested"),
    onAlwaysAllow: (decision) => calls.push(decision),
    alwaysTarget: "search_docs",
    alwaysScope: "in this project",
  };
  const confirmation = confirmationPrimitive(options);
  assert.equal(confirmation.get().alwaysLabel, "Always allow `search_docs` in this project");
  assert.equal(confirmation.get().alwaysName, "Always allow search_docs in this project");
  confirmation.api.alwaysAllow();
  assert.deepEqual(calls, [{ approvalId: "a", generation: 1, always: true, scope: "in this project" }]);
  confirmation.setOptions({
    ...options,
    approval: request("responded", 1, { approved: true, always: true, scope: "in this project" }),
  });
  assert.equal(confirmation.get().outcome, "Always allowed `search_docs` in this project");

  const danger = confirmationPrimitive({ ...options, risk: "danger" });
  assert.equal(danger.get().canAlwaysAllow, false);
  assert.equal(danger.api.alwaysAllow, undefined);
  danger.api.press("always");
  assert.equal(calls.length, 1);
});

test("a denial keeps its reason apart from its words, and each outcome has its mark", () => {
  const denied = confirmationPrimitive({
    approval: request("responded", 1, { approved: false, reason: "Too broad" }),
  });
  assert.equal(denied.get().outcome, "Denied:");
  assert.equal(denied.get().outcomeReason, "Too broad");
  assert.equal(denied.get().outcomeMark, "denied");
  const expired = confirmationPrimitive({ approval: request("expired"), onApprove: () => {} });
  assert.equal(expired.get().outcome, "Expired before a decision");
  assert.equal(expired.get().outcomeMark, "expired");
  assert.equal(expired.api.approve, undefined);
});

test("the request's reason shows where riskText does, and riskText wins", () => {
  const approval = { ...request("requested"), requestReason: "Writes outside the project" };
  const confirmation = confirmationPrimitive({ approval });
  assert.equal(confirmation.get().riskText, "Writes outside the project");
  confirmation.setOptions({ approval, riskText: "Changes how releases publish." });
  assert.equal(confirmation.get().riskText, "Changes how releases publish.");
});

test("host decisions replace the built-ins and send the selected id with the request generation", () => {
  const calls = [];
  const confirmation = confirmationPrimitive({
    approval: request("requested", 3),
    onApprove: () => assert.fail("built-in approval shouldn't be offered"),
    decisionOptions: [{ id: "approve", label: "Allow for this session", variant: "primary" }],
    onDecision: (decision, details) => calls.push({ decision, source: details.source }),
  });

  assert.equal(confirmation.api.approve, undefined);
  confirmation.api.press("approve");
  withSource("agent", () => confirmation.api.pressOption("approve"));
  confirmation.api.pressOption("unknown");
  assert.deepEqual(calls, []);
  withSource("keyboard", () => confirmation.api.pressOption("approve"));
  assert.deepEqual(calls, [
    { decision: { approvalId: "a", generation: 3, optionId: "approve" }, source: "keyboard" },
  ]);
});

test("host choices render with accessible names and warnings while built-in choices stay absent", () => {
  const html = checkServer(
    confirmationPrimitive,
    {
      approval: request("requested"),
      decisionOptions: [{ id: "session", label: "Allow for this session", warning: "Covers future syncs" }],
      onDecision: () => {},
      onApprove: () => {},
    },
    '<root><choices><approve></approve><option value="session"></option></choices></root>',
  );
  assert.match(html, /aria-label="Allow for this session"/);
  assert.match(html, /aria-description="Covers future syncs"/);
  assert.doesNotMatch(html, /data-slot="kind-confirmation-approve"/);
});

test("host choices share one lock and a rejected decision can be retried", async () => {
  const calls = [];
  const reply = deferred();
  const confirmation = confirmationPrimitive({
    approval: request("requested"),
    decisionOptions: [
      { id: "once", label: "Allow once" },
      { id: "cancel", label: "Cancel" },
      { id: "remember", label: "Remember", disabled: true },
    ],
    onDecision: ({ optionId }) => {
      calls.push(optionId);
      if (optionId === "once") return reply.promise;
    },
  });
  confirmation.api.pressOption("remember");
  confirmation.api.pressOption("once");
  confirmation.api.pressOption("cancel");
  assert.deepEqual(calls, ["once"]);
  reply.reject(new Error("offline"));
  await tick();
  confirmation.api.pressOption("cancel");
  await tick();
  confirmation.api.pressOption("once");
  assert.deepEqual(calls, ["once", "cancel"]);
});

for (const phase of ["press", "settle"]) {
  test(`a synchronous subscriber cannot send a second decision during ${phase}`, async () => {
    const calls = [];
    const reply = deferred();
    const confirmation = confirmationPrimitive({
      approval: request("requested"),
      decisionOptions: [
        { id: "once", label: "Allow once" },
        { id: "cancel", label: "Cancel" },
      ],
      onDecision: ({ optionId }) => {
        calls.push(optionId);
        return reply.promise;
      },
    });
    let sawPending = false;
    let locked;
    const unsubscribe = confirmation.subscribe(() => {
      const { pressedOption, pending, sent } = confirmation.get();
      sawPending ||= pending;
      if (
        locked !== undefined ||
        pressedOption !== "once" ||
        (phase === "settle" && (!sawPending || pending))
      )
        return;
      locked = phase === "press" ? pending : sent;
      confirmation.api.pressOption("cancel");
    });
    confirmation.api.pressOption("once");
    reply.resolve();
    await tick();
    unsubscribe();
    assert.deepEqual(calls, ["once"]);
    assert.equal(locked, true);
  });
}

test("a new request generation ignores the old host decision's result and keeps its recorded outcome", async () => {
  const replies = [deferred(), deferred()];
  const decisions = [];
  const options = {
    decisionOptions: [{ id: "later", label: "Not now" }],
    onDecision: (decision) => {
      decisions.push(decision);
      return replies[decisions.length - 1].promise;
    },
  };
  const confirmation = confirmationPrimitive({ ...options, approval: request("requested") });
  confirmation.api.pressOption("later");
  confirmation.setOptions({ ...options, approval: request("requested", 2) });
  confirmation.api.pressOption("later");
  replies[0].resolve();
  await tick();
  confirmation.api.pressOption("later");
  assert.deepEqual(
    decisions.map(({ generation }) => generation),
    [1, 2],
  );
  confirmation.setOptions({
    ...options,
    approval: request("responded", 2, { approved: false, reason: "Not now" }),
  });
  replies[1].reject(new Error("late"));
  await tick();
  assert.equal(confirmation.get().outcome, "Denied:");
  assert.equal(confirmation.get().outcomeReason, "Not now");
  assert.equal(confirmation.get().pending, false);
});

test("a decision option with a reason opens the box first, and its second press sends the feedback", () => {
  const calls = [];
  const confirmation = confirmationPrimitive({
    approval: request("requested"),
    decisionOptions: [
      { id: "run", label: "Run it" },
      { id: "revise", label: "Revise", reason: true },
    ],
    onDecision: (decision) => calls.push(decision),
  });
  withSource("keyboard", () => confirmation.api.pressOption("revise"));
  assert.equal(confirmation.get().composingOption, "revise");
  assert.equal(confirmation.api.reasonState(confirmation.get()).label, "Feedback");
  confirmation.api.cancelReason();
  assert.equal(confirmation.get().composingOption, undefined);
  withSource("keyboard", () => confirmation.api.pressOption("revise"));
  withSource("keyboard", () => confirmation.api.pressOption("revise"));
  assert.deepEqual(calls, [{ approvalId: "a", generation: 1, optionId: "revise" }]);
});

test("a read-only or disabled request offers no decision, and a past one shows its option and who chose it", () => {
  const calls = [];
  const options = {
    decisionOptions: [{ id: "revise", label: "Revise", reason: true }],
    onDecision: (decision) => calls.push(decision),
    onApprove: (decision) => calls.push(decision),
  };
  const disabled = confirmationPrimitive({ ...options, approval: request("requested"), disabled: true });
  withSource("keyboard", () => disabled.api.pressOption("revise"));
  assert.deepEqual(calls, []);
  const past = confirmationPrimitive({
    ...options,
    readOnly: true,
    approval: request("responded", 1, {
      approved: false,
      optionId: "revise",
      reason: "Use staging",
      by: "Alex",
      at: "2026-11-17T10:02:00Z",
    }),
  });
  assert.equal(past.get().outcome, "Revise");
  assert.equal(past.get().outcomeReason, "Use staging");
  assert.equal(past.get().byline, "Alex · Nov 17, 2026, 10:02 AM");
});
