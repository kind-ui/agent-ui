import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createSpeechSynthesis, messagePrimitive } from "@kind-ui/agent-ui/core";

// A browser's speech synthesis: `spoken` holds each utterance, which ends when the test calls `onend`.
const install = () => {
  const spoken = [];
  globalThis.SpeechSynthesisUtterance = class {
    lang = "";
    constructor(text) {
      this.text = text;
    }
  };
  globalThis.speechSynthesis = {
    speak: (utterance) => void spoken.push(utterance),
    cancel: () => spoken.at(-1)?.onerror?.({ error: "interrupted" }),
  };
  globalThis.document = { documentElement: { lang: "en-GB" } };
  return { spoken };
};

afterEach(() => {
  delete globalThis.SpeechSynthesisUtterance;
  delete globalThis.speechSynthesis;
  delete globalThis.document;
});

test("speech synthesis reads in the page's language, resolves at the end, and stops when aborted", async () => {
  const { spoken } = install();
  const speech = createSpeechSynthesis();
  const ended = speech.speak("Hello", new AbortController().signal);
  assert.equal(spoken[0].text, "Hello");
  assert.equal(spoken[0].lang, "en-GB");
  spoken[0].onend();
  await ended;

  const controller = new AbortController();
  const stopped = speech.speak("Again", controller.signal);
  controller.abort();
  await stopped;
});

test("long text is read a few sentences at a time, and ends with its last piece", async () => {
  const { spoken } = install();
  const sentence = `${"word ".repeat(23)}ends.`;
  const long = `${"x".repeat(250)} tail.`;
  let done = false;
  const reading = createSpeechSynthesis()
    .speak(`${sentence} ${sentence} ${sentence} ${long}`, new AbortController().signal)
    .then(() => (done = true));
  assert.ok(spoken.length > 3, "four long sentences can't share a piece");
  assert.ok(spoken.every((utterance) => utterance.text.length <= 201));
  assert.equal(
    spoken.map((utterance) => utterance.text).join(""),
    `${sentence} ${sentence} ${sentence} ${long}`,
  );
  spoken[0].onend?.();
  await Promise.resolve();
  assert.equal(done, false);
  spoken.at(-1).onend();
  await reading;
});

test("speech synthesis rejects without a browser voice, and on a real error", async () => {
  await assert.rejects(createSpeechSynthesis().speak("Hi", new AbortController().signal), /unsupported/);
  const { spoken } = install();
  const failed = createSpeechSynthesis({ lang: "fr" }).speak("Salut", new AbortController().signal);
  assert.equal(spoken[0].lang, "fr");
  spoken[0].onerror({ error: "synthesis-failed" });
  await assert.rejects(failed, /synthesis-failed/);
});

test("one message reads at a time, and Read aloud is offered only once it settles", async () => {
  const signals = [];
  const speech = { speak: (_text, signal) => new Promise(() => void signals.push(signal)) };
  const streaming = messagePrimitive({ text: "Hi", status: "streaming", speech });
  assert.equal(streaming.api.readAloud, undefined);
  const first = messagePrimitive({ text: "One", speech });
  const second = messagePrimitive({ text: "Two", speech });
  first.api.readAloud();
  await Promise.resolve();
  assert.equal(first.get().speaking, true);
  assert.equal(first.api.readAloud, undefined);
  second.api.readAloud();
  await Promise.resolve();
  assert.equal(signals[0].aborted, true);
  assert.equal(first.get().speaking, false);
  second.api.stopReading();
  assert.equal(signals[1].aborted, true);
  assert.equal(second.get().speaking, false);
});
