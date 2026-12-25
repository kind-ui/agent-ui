import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createAudioSpeech, createSpeechSynthesis, messagePrimitive } from "@kind-ui/agent-ui/core";

// A browser's speech synthesis: `spoken` holds each utterance, which ends when the test calls `onend`. As in Chrome
// and Safari, `cancel()` keeps a pause, and a paused synthesis reads nothing it's given.
const install = () => {
  const spoken = [];
  let paused = false;
  globalThis.SpeechSynthesisUtterance = class {
    lang = "";
    constructor(text) {
      this.text = text;
    }
  };
  globalThis.speechSynthesis = {
    speak: (utterance) => void (paused || spoken.push(utterance)),
    cancel: () => spoken.at(-1)?.onerror?.({ error: "interrupted" }),
    pause: () => {
      paused = true;
    },
    resume: () => {
      paused = false;
    },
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

test("long text is read a few sentences at a time, one after another, and ends with its last piece", async () => {
  const { spoken } = install();
  const sentence = `${"word ".repeat(23)}ends.`;
  const long = `${"x".repeat(250)} tail.`;
  let done = false;
  const reading = createSpeechSynthesis()
    .speak(`${sentence} ${sentence} ${sentence} ${long}`, new AbortController().signal)
    .then(() => (done = true));
  assert.equal(spoken.length, 1, "the next piece waits for the one before");
  while (!done && spoken.length < 20) {
    spoken.at(-1).onend();
    await Promise.resolve();
  }
  await reading;
  assert.ok(spoken.length > 3, "four long sentences can't share a piece");
  assert.ok(spoken.every((utterance) => utterance.text.length <= 201));
  assert.equal(
    spoken.map((utterance) => utterance.text).join(""),
    `${sentence} ${sentence} ${sentence} ${long}`,
  );
});

test("a reading starts at its own speed, and a new one reaches its next piece", () => {
  const { spoken } = install();
  const speech = createSpeechSynthesis();
  const first = new AbortController();
  void speech.speak("One. ".repeat(60), first.signal, { rate: 1.5 });
  assert.equal(spoken[0].rate, 1.5);
  speech.setRate(2);
  spoken[0].onend();
  assert.equal(spoken[1].rate, 2);
  first.abort();
  // Another reader, like Message's Read aloud, passes no speed and reads at 1.
  void speech.speak("Two.", new AbortController().signal);
  assert.equal(spoken.at(-1).rate, 1);
});

test("a reading stopped while paused doesn't leave the next one silent", () => {
  const { spoken } = install();
  const speech = createSpeechSynthesis();
  const first = new AbortController();
  void speech.speak("One.", first.signal);
  speech.pause();
  first.abort();
  void speech.speak("Two.", new AbortController().signal);
  assert.equal(spoken.at(-1).text, "Two.");
  // A pause another reader left behind is cleared too.
  speech.pause();
  void speech.speak("Three.", new AbortController().signal);
  assert.equal(spoken.at(-1).text, "Three.");
});

test("audio speech plays what load makes at the speed it's given, and stops when aborted", async () => {
  const played = [];
  const { createObjectURL, revokeObjectURL } = URL;
  globalThis.URL.createObjectURL = (blob) => `blob:${blob.type}`;
  const revoked = [];
  globalThis.URL.revokeObjectURL = (url) => revoked.push(url);
  globalThis.Audio = class {
    paused = true;
    constructor(src) {
      this.src = src;
      played.push(this);
    }
    play() {
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
  };
  const loads = [];
  const speech = createAudioSpeech(
    async (text, signal) => {
      loads.push({ text, signal });
      return new Uint8Array([1, 2]);
    },
    { mediaType: "audio/mpeg" },
  );
  const done = speech.speak("Hi", new AbortController().signal, { rate: 1.25 });
  await new Promise((resolve) => setTimeout(resolve));
  assert.equal(loads[0].text, "Hi");
  assert.equal(played[0].src, "blob:audio/mpeg");
  assert.equal(played[0].playbackRate, 1.25);
  speech.setRate(2);
  assert.equal(played[0].playbackRate, 2);
  speech.pause();
  assert.equal(played[0].paused, true);
  speech.resume();
  assert.equal(played[0].paused, false);
  played[0].onended();
  await done;
  assert.deepEqual(revoked, ["blob:audio/mpeg"]);

  const controller = new AbortController();
  const stopped = speech.speak("Bye", controller.signal);
  await new Promise((resolve) => setTimeout(resolve));
  controller.abort();
  await stopped;
  assert.equal(played[1].paused, true);
  delete globalThis.Audio;
  Object.assign(URL, { createObjectURL, revokeObjectURL });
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
