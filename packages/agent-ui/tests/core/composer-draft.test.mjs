import assert from "node:assert/strict";
import { test } from "node:test";
import * as core from "@kind-ui/agent-ui/core";
import { setAnnouncer } from "../../../../node_modules/@ui-sdk/core/dist/foundation/platform/announce.js";

const { composerPrimitive, draftAfterSettle, isSubmittable } = core;

const d = (text, attachments = []) => ({ text, tokens: [], attachments });

test("custom triggers keep their boundary and do not replace configured mentions", () => {
  const picked = [];
  const skill = { value: "format", label: "Format skill" };
  const composer = composerPrimitive({
    mentions: [{ value: "file", label: "File" }],
    triggers: [
      {
        char: "@",
        boundary: "any",
        items: [skill],
        onPick: () => assert.fail("built-in mention was replaced"),
      },
      { char: "$", boundary: "word", items: [skill], onPick: (item) => void picked.push(item) },
      { char: "#", boundary: "any", items: [] },
    ],
  });
  const { triggers, onSelect } = composer.api.partState.triggerMenu(composer.get());
  assert.deepEqual(
    triggers.map(({ char, type, boundary }) => [char, type, boundary]),
    [
      ["@", "mention", undefined],
      ["$", undefined, "word"],
      ["#", undefined, "anywhere"],
    ],
  );
  let prevented = false;
  onSelect("file", { trigger: "@", preventDefault: () => assert.fail("built-in mention was cancelled") });
  onSelect("format", {
    trigger: "$",
    preventDefault: () => {
      prevented = true;
    },
  });
  assert.deepEqual(picked, [skill]);
  assert.equal(prevented, true);
});

test("held send waits for the running turn and leaves the next draft alone", async () => {
  const sent = [];
  const options = { holdSend: true, onSubmit: (draft) => sent.push(draft.text) };
  const composer = composerPrimitive({ ...options, running: true, defaultValue: d("Follow up") });
  let held;
  composer.api.bindHeldQueue((item) => {
    held = item;
  });
  composer.api.submit();
  assert.deepEqual(sent, []);
  assert.equal(held.item.title, "Follow up");
  assert.equal(composer.get().value.text, "");
  composer.api.setValue("New draft");
  composer.setOptions({ ...options, running: false });
  await Promise.resolve();
  assert.deepEqual(sent, ["Follow up"]);
  assert.equal(held, undefined);
  assert.equal(composer.get().value.text, "New draft");
});

test("a controlled held send waits for the owner to clear the draft", async () => {
  const sent = [];
  let next;
  const options = {
    holdSend: true,
    running: true,
    value: d("Follow up"),
    onValueChange: (value) => {
      next = value;
    },
    onSubmit: (draft) => sent.push(draft.text),
  };
  const composer = composerPrimitive(options);
  let held;
  composer.api.bindHeldQueue((item) => {
    held = item;
  });
  composer.api.submit();
  assert.deepEqual(next, d(""));
  assert.equal(held, undefined);
  composer.setOptions({ ...options, running: false, value: { ...next } });
  await Promise.resolve();
  assert.deepEqual(sent, ["Follow up"]);
  assert.equal(held, undefined);
});

test("a controlled stash commits only after the matching draft is accepted", () => {
  let proposed;
  const options = {
    draftStash: true,
    draftKey: "one",
    value: d("Park this"),
    onValueChange: (value) => {
      proposed = value;
    },
  };
  const composer = composerPrimitive(options);
  assert.equal(composer.api.stashDraft?.(), true);
  assert.equal(composer.get().stashed, false);
  composer.setOptions({ ...options, value: { ...proposed } });
  assert.equal(composer.get().stashed, true);
  assert.equal(composer.api.restoreStash(), true);
  composer.setOptions({ ...options, value: d("Different draft") });
  assert.equal(composer.get().stashed, true);
  composer.setOptions({ ...options, value: proposed });
  assert.equal(composer.get().stashed, true);
});

test("ordinary Send abandons an unaccepted controlled stash", () => {
  const sent = [];
  const composer = composerPrimitive({
    value: d("Send this"),
    draftStash: true,
    onValueChange: () => {},
    onSubmit: (draft) => sent.push(draft.text),
  });
  assert.equal(composer.api.stashDraft?.(), true);
  composer.api.submit();
  assert.deepEqual(sent, ["Send this"]);
  assert.equal(composer.get().stashed, false);
});

test("a held message cannot send or be removed while its controlled edit is pending", async () => {
  const sent = [];
  const options = {
    value: d("Follow up"),
    running: true,
    holdSend: true,
    onValueChange: () => {},
    onSubmit: (draft) => sent.push(draft.text),
  };
  const composer = composerPrimitive(options);
  let held;
  composer.api.bindHeldQueue((item) => {
    held = item;
  });
  composer.api.submit();
  composer.setOptions({ ...options, value: d("") });
  const remove = held.remove;
  assert.equal(held.edit("keyboard"), true);
  assert.equal(remove(), false);
  composer.setOptions({ ...options, running: false, value: d("") });
  assert.equal(held.send, undefined);
  await Promise.resolve();
  assert.deepEqual(sent, []);
  composer.setOptions({ ...options, running: false });
  assert.equal(held, undefined);
  assert.equal(composer.get().value.text, "Follow up");
});

test("custom send keys match the menu label and override only that mode", () => {
  const sent = [];
  const composer = composerPrimitive({
    running: true,
    defaultValue: d("Follow up"),
    onSteer: (_, { mode }) => sent.push(mode),
    sendShortcuts: { queue: "alt+q" },
  });
  const press = (key) =>
    Object.assign(new Event("keydown", { cancelable: true }), {
      key,
      altKey: true,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
    });
  assert.equal(composer.api.sendKeydown(press("Enter")), false);
  assert.equal(composer.api.sendKeydown(press("q")), true);
  assert.deepEqual(sent, ["queue"]);
});

test("editing a pending submission back to its original text does not queue it twice", async () => {
  const request = Promise.withResolvers();
  const options = { holdSend: true, onSubmit: () => request.promise };
  const composer = composerPrimitive({ ...options, defaultValue: d("First") });
  let held;
  composer.api.bindHeldQueue((item) => {
    held = item;
  });
  composer.api.submit();
  composer.setOptions({ ...options, running: true });
  composer.api.setValue("First!");
  composer.api.setValue("First");
  composer.api.submit();
  assert.equal(held, undefined);
  request.resolve();
  await request.promise;
  composer.api.setValue("Follow up");
  composer.api.submit();
  assert.equal(held.item.title, "Follow up");
});

test("a disconnected held queue does not block ordinary sends", async () => {
  const sent = [];
  const options = { holdSend: true, onSubmit: (draft) => sent.push(draft.text) };
  const composer = composerPrimitive({ ...options, running: true, defaultValue: d("Held") });
  const unbind = composer.api.bindHeldQueue(() => {});
  composer.api.submit();
  unbind();
  composer.setOptions(options);
  await Promise.resolve();
  composer.api.setValue("New message");
  composer.api.submit();
  assert.deepEqual(sent, ["New message"]);
  let held;
  composer.api.bindHeldQueue((item) => {
    held = item;
  });
  assert.equal(held.item.title, "Held");
});

test("editing a held message returns its complete draft and cancelling prevents delivery", async () => {
  const sent = [];
  const options = { holdSend: true, onSubmit: (draft) => sent.push(draft) };
  const draft = d("Follow up", [file()]);
  const composer = composerPrimitive({ ...options, running: true, defaultValue: draft });
  let held;
  composer.api.bindHeldQueue((item) => {
    held = item;
  });
  composer.api.submit();
  assert.equal(held.edit("keyboard"), true);
  assert.deepEqual(composer.get().value, draft);
  composer.api.submit();
  held.remove();
  composer.setOptions({ ...options, running: false });
  await Promise.resolve();
  assert.equal(held, undefined);
  assert.deepEqual(sent, []);
});

test("held edit keeps its draft if the host switches conversations during the edit", () => {
  const options = { holdSend: true, running: true, draftKey: "one", onSubmit: () => {} };
  const composer = composerPrimitive({ ...options, defaultValue: d("Held") });
  let held;
  composer.api.bindHeldQueue((item) => {
    held = item;
  });
  composer.api.submit();
  composer.setOptions({
    ...options,
    onValueChange: () => composer.setOptions({ ...options, draftKey: "two" }),
  });
  assert.equal(held.edit("keyboard"), false);
  assert.equal(composer.get().value.text, "");
  assert.equal(held, undefined);
  composer.setOptions(options);
  assert.equal(held.item.title, "Held");
});

test("a failed held send stays queued for manual retry", async () => {
  const submissions = [];
  const options = {
    holdSend: true,
    onStop: () => {},
    onSubmit: (draft) => {
      const request = Promise.withResolvers();
      submissions.push({ draft, ...request });
      return request.promise;
    },
  };
  const composer = composerPrimitive({ ...options, running: true, defaultValue: d("Follow up") });
  let held;
  composer.api.bindHeldQueue((item) => {
    held = item;
  });
  composer.api.submit();
  composer.setOptions({ ...options, running: false });
  await Promise.resolve();
  assert.equal(held.item.description, "Sending");
  assert.equal(composer.get().pending, true);
  assert.equal(typeof composer.api.stop, "function");
  assert.equal(held.remove, undefined);
  submissions[0].reject(new Error("Offline"));
  await Promise.resolve();
  assert.equal(submissions.length, 1);
  assert.equal(held.send(), true);
  assert.deepEqual(
    submissions.map(({ draft }) => draft.text),
    ["Follow up", "Follow up"],
  );
  submissions[1].resolve();
  await Promise.resolve();
  assert.equal(held, undefined);
  assert.equal(composer.get().pending, false);
});

test("a held message is never sent into the next conversation", async () => {
  const sent = [];
  const options = { holdSend: true, onSubmit: (draft) => sent.push(draft.text) };
  const composer = composerPrimitive({
    ...options,
    running: true,
    draftKey: "one",
    defaultValue: d("Follow up"),
  });
  let held;
  composer.api.bindHeldQueue((item) => {
    held = item;
  });
  composer.api.submit();
  composer.setOptions({ ...options, draftKey: "two" });
  await Promise.resolve();
  assert.equal(held, undefined);
  assert.deepEqual(sent, []);
  composer.setOptions({ ...options, draftKey: "one" });
  await Promise.resolve();
  assert.deepEqual(sent, []);
  assert.equal(held.send(), true);
  assert.deepEqual(sent, ["Follow up"]);
});

test("a draft stash refuses to overwrite a fresh draft and follows its conversation", () => {
  const options = { draftStash: true };
  const composer = composerPrimitive({ ...options, draftKey: "one", defaultValue: d("Park this") });
  assert.equal(composer.api.stashDraft(), true);
  assert.deepEqual(composer.get().value, d(""));
  composer.api.setValue("New draft");
  assert.equal(composer.api.restoreStash, undefined);
  composer.api.setValue("");
  composer.setOptions({ ...options, draftKey: "two" });
  assert.equal(composer.api.restoreStash, undefined);
  composer.setOptions({ ...options, draftKey: "one" });
  assert.equal(composer.api.restoreStash(), true);
  assert.deepEqual(composer.get().value, d("Park this"));
});

test("cancelling a stash change keeps both drafts in place", () => {
  let refuse = true;
  const options = {
    draftStash: true,
    defaultValue: d("Park this"),
    onValueChange: (_, details) => {
      if (refuse) details.cancel();
    },
  };
  const composer = composerPrimitive(options);
  assert.equal(composer.api.stashDraft(), false);
  assert.deepEqual(composer.get().value, d("Park this"));
  refuse = false;
  assert.equal(composer.api.stashDraft(), true);
  refuse = true;
  assert.equal(composer.api.restoreStash(), false);
  assert.deepEqual(composer.get().value, d(""));
  refuse = false;
  assert.equal(composer.api.restoreStash(), true);
  assert.deepEqual(composer.get().value, d("Park this"));
});

const file = (error) => ({
  id: "f",
  file: {},
  name: "a.txt",
  size: 1,
  mediaType: "text/plain",
  ...(error ? { error } : {}),
});

test("whitespace-only draft is not submittable", () => assert.equal(isSubmittable(d("   ")), false));

test("the prompt length limit blocks sending without trimming the draft", () => {
  const sent = [];
  const composer = composerPrimitive({
    maxLength: 4,
    defaultValue: d("12345"),
    onSubmit: (draft) => sent.push(draft.text),
  });
  composer.api.submit();
  assert.deepEqual(sent, []);
  assert.equal(composer.get().value.text, "12345");
  composer.api.setValue("1234");
  composer.api.submit();
  assert.deepEqual(sent, ["1234"]);
});

test("the prompt length limit also blocks steering and queueing", () => {
  const sent = [];
  const composer = composerPrimitive({
    maxLength: 4,
    running: true,
    defaultValue: d("12345"),
    onSteer: (draft) => sent.push(draft.text),
  });
  assert.equal(composer.api.steer, undefined);
  assert.equal(composer.api.queue, undefined);
  assert.deepEqual(sent, []);
});

const tab = (options = {}) =>
  Object.assign(new Event("keydown", { cancelable: true }), {
    key: "Tab",
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...options,
  });

test("Tab accepts a suggestion in an empty editor without sending it", () => {
  const changes = [];
  const composer = composerPrimitive({
    suggestion: "Explain the changes",
    onValueChange: (draft, details) => changes.push([draft.text, details.reason]),
    onSubmit: () => assert.fail("Tab must not send"),
  });
  const key = tab();
  assert.equal(composer.api.sendKeydown(key), true);
  assert.equal(key.defaultPrevented, true);
  assert.deepEqual(changes, [["Explain the changes", "suggestion"]]);
  assert.equal(composer.api.sendKeydown(tab()), false);
});

test("a suggestion leaves Shift+Tab, composition and an existing draft alone", () => {
  const composer = composerPrimitive({ suggestion: "A suggestion" });
  assert.equal(composer.api.sendKeydown(tab({ shiftKey: true })), false);
  assert.equal(composer.api.sendKeydown(tab({ isComposing: true })), false);
  composer.api.setValue(" ");
  assert.equal(composer.api.sendKeydown(tab()), false);
});

test("active drafts replace malformed storage the next time they are edited", () => {
  let json = "not JSON";
  const storage = {
    get: () => json,
    set: (value) => {
      json = value;
      return true;
    },
    remove: () => {
      json = undefined;
      return true;
    },
  };
  const instance = composerPrimitive({ draftKey: "one", draftStorage: storage });
  const unbind = instance.api.bindDraft();
  instance.api.setValue("Fresh");
  assert.deepEqual(JSON.parse(json), { one: { text: "Fresh", tokens: [] } });
  unbind();
  instance.destroy();
});

test("the prompt limit counts visible graphemes, including token labels", () => {
  const text = "👩🏽‍💻[@Ada](mention:ada)[@Secret redacted](redacted:secret)";
  const sent = [];
  const composer = composerPrimitive({ maxLength: 19, onSubmit: (draft) => sent.push(draft.text) });
  composer.api.setValue(`${text}!`);
  composer.api.submit();
  assert.deepEqual(sent, []);
  composer.api.setValue(text);
  composer.api.submit();
  assert.deepEqual(sent, [text]);
});

test("clipboard scanning fails closed before loading and announces each paste outcome", async (t) => {
  const announcements = [];
  setAnnouncer((text, priority) => announcements.push([text, priority]));
  t.after(() => setAnnouncer(undefined));
  const instance = composerPrimitive({ redactSecrets: true });
  const { codec } = instance.api.partState.input(instance.get()).tokenInput;
  const key = `-----BEGIN PRIVATE KEY-----\nMI${"A".repeat(110)}\n-----END PRIVATE KEY-----`;
  assert.equal(codec.parse(key)[0].label, "Paste could not be scanned");
  await import("../../dist/core/composer/redact.js");
  assert.equal(codec.parse("x".repeat(256 * 1024 + 1))[0].label, "Paste too large to scan");
  const value = codec?.parse(`Before\n${key}\nAfter`);
  assert.deepEqual(value, [
    "Before\n",
    { type: "redacted", value: "secret", label: "Secret redacted" },
    "\nAfter",
  ]);
  const [mention] = codec.parse("[@Ada](mention:ada)");
  assert.equal(mention.type, "mention");
  assert.equal(mention.value, "ada");
  const awsKey = "Aa0123456789".repeat(3) + "bcde";
  assert.deepEqual(codec.parse(`Before\nAWS_SECRET_ACCESS_KEY="${awsKey}"\nAfter`), [
    "Before\n",
    { type: "redacted", value: "secret", label: "Secret redacted" },
    '"\nAfter',
  ]);
  assert.deepEqual(announcements, [
    ["Paste could not be scanned", "assertive"],
    ["Paste too large to scan, text not inserted", "assertive"],
    ["Secret redacted from paste", "assertive"],
    ["Secret redacted from paste", "assertive"],
  ]);
  instance.destroy();
});

test("a token or a valid attachment is submittable; an attachment with an error is not", () => {
  assert.equal(
    isSubmittable({
      text: "",
      tokens: [{ id: "t", kind: "mention", value: "a", label: "A" }],
      attachments: [],
    }),
    true,
  );
  assert.equal(isSubmittable(d("", [file()])), true);
  assert.equal(isSubmittable(d("", [file("size")])), false);
});

test("resolved clears an unchanged draft", () =>
  assert.deepEqual(draftAfterSettle(d("hi"), d("hi"), "resolved"), d("")));
test("resolved keeps newer edits", () =>
  assert.deepEqual(draftAfterSettle(d("hi there"), d("hi"), "resolved"), d("hi there")));
test("resolved keeps an attachment added meanwhile", () =>
  assert.deepEqual(draftAfterSettle(d("hi", [file()]), d("hi"), "resolved"), d("hi", [file()])));
test("rejected keeps the draft", () =>
  assert.deepEqual(draftAfterSettle(d("hi"), d("hi"), "rejected"), d("hi")));

test("value and defaultValue are mutually exclusive", () =>
  assert.throws(() => composerPrimitive({ value: d("a"), defaultValue: d("b") }), {
    name: "TypeError",
    message: "Composer: value and defaultValue are mutually exclusive",
  }));

test("submit snapshots the draft, locks until it settles, and ignores a settlement after destroy", async () => {
  const submitted = [];
  let settle;
  const composer = composerPrimitive({
    defaultValue: d("hi"),
    onSubmit: (draft) => {
      submitted.push(draft);
      return new Promise((resolve) => {
        settle = resolve;
      });
    },
  });
  composer.api.submit();
  composer.api.submit();
  assert.equal(submitted.length, 1);
  assert.equal(composer.get().pending, true);
  composer.destroy();
  settle();
  await Promise.resolve();
  assert.equal(composer.get().pending, true);
});

test("stop is offered only while pending with onStop", async () => {
  let settle;
  const composer = composerPrimitive({
    defaultValue: d("hi"),
    onSubmit: () => new Promise((resolve) => (settle = resolve)),
    onStop: () => {},
  });
  assert.equal(composer.api.stop, undefined);
  composer.api.submit();
  assert.equal(typeof composer.api.stop, "function");
  settle();
  await new Promise((resolve) => setTimeout(resolve));
  assert.equal(composer.api.stop, undefined);
  assert.deepEqual(composer.get().value, d(""));
});

test("appendText adds trimmed text after one space, reports dictation and its source, and refuses blank or disabled", () => {
  const changes = [];
  const composer = composerPrimitive({
    defaultValue: d("Hi  "),
    onValueChange: (value, details) => changes.push([value.text, details.reason, details.source]),
  });
  assert.equal(composer.api.appendText("  there ", "mouse"), true);
  assert.equal(composer.get().value.text, "Hi there");
  assert.equal(composer.api.appendText("next"), true);
  assert.deepEqual(changes, [
    ["Hi there", "dictation", "mouse"],
    ["Hi there next", "dictation", "programmatic"],
  ]);
  assert.equal(composer.api.appendText("   "), false);
  assert.equal(composerPrimitive({ disabled: true }).api.appendText("x"), false);
});

test("steerModes offers only the ways to send the host has, and Stop and send only with steer", async () => {
  const sent = [];
  const running = (steerModes) =>
    composerPrimitive({
      defaultValue: d("hi"),
      running: true,
      onStop: () => {},
      onSteer: (_draft, { mode }) => void sent.push(mode),
      steerModes,
    });
  const queueOnly = running(["queue"]);
  assert.equal(queueOnly.get().steerMode, "queue");
  assert.equal(queueOnly.get().stopAndSend, false);
  assert.equal(queueOnly.api.steer, undefined);
  assert.equal(queueOnly.api.stopAndSend, undefined);
  assert.deepEqual(
    queueOnly.api.partState.sendMenu(queueOnly.get()).items.map(({ value }) => value),
    ["queue"],
  );
  queueOnly.api.sendDraft();
  await Promise.resolve();
  assert.deepEqual(sent, ["queue"]);

  const steerOnly = running(["steer"]);
  assert.equal(steerOnly.api.queue, undefined);
  assert.equal(steerOnly.get().stopAndSend, true);
  assert.deepEqual(running([]).get().steerModes, ["steer", "queue"]);
});
