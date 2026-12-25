import assert from "node:assert/strict";
import { test } from "node:test";
import * as core from "@kind-ui/agent-ui/core";
import { setAnnouncer } from "../../../../node_modules/@ui-sdk/core/dist/foundation/platform/announce.js";

const { composerPrimitive, draftAfterSettle, isSubmittable } = core;

const d = (text, attachments = []) => ({ text, tokens: [], attachments });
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
