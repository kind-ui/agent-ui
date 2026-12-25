import assert from "node:assert/strict";
import { test } from "node:test";
import { messagePrimitive, readAloudPrimitive } from "@kind-ui/agent-ui/core";

// A voice the test drives: each `speak` waits until the test ends or fails it.
const voice = ({ pausable = true } = {}) => {
  const calls = [];
  const runs = [];
  const speech = {
    speak: (text, signal, options) =>
      new Promise((resolve, reject) => {
        runs.push({ text, signal, rate: options?.rate, resolve, reject });
        signal.addEventListener("abort", () => resolve());
      }),
    setRate: (rate) => calls.push(["rate", rate]),
    ...(pausable && { pause: () => calls.push(["pause"]), resume: () => calls.push(["resume"]) }),
  };
  return { speech, calls, runs };
};

test("reads, pauses, resumes and stops, offering each action only when it applies", async () => {
  const { speech, calls, runs } = voice();
  const reader = readAloudPrimitive({ text: "Hello there.", speech });
  assert.equal(reader.api.stop, undefined);
  assert.equal(reader.api.resume, undefined);
  assert.equal(reader.api.read(), true);
  assert.equal(reader.get().phase, "reading");
  assert.equal(runs[0].text, "Hello there.");
  assert.equal(runs[0].rate, 1);
  assert.equal(reader.api.read, undefined);
  reader.api.pause();
  assert.equal(reader.get().phase, "paused");
  assert.equal(reader.api.pause, undefined);
  reader.api.resume();
  assert.equal(reader.get().phase, "reading");
  reader.api.stop();
  assert.equal(reader.get().phase, "idle");
  assert.equal(runs[0].signal.aborted, true);
  assert.deepEqual(calls, [["pause"], ["resume"]]);
});

test("ends by itself when the voice finishes, and a failure goes back to idle", async () => {
  const { speech, runs } = voice();
  const reader = readAloudPrimitive({ text: "Hi", speech });
  reader.api.read();
  runs[0].resolve();
  await new Promise((resolve) => setTimeout(resolve));
  assert.equal(reader.get().phase, "idle");
  reader.api.read();
  runs[1].reject(new Error("unsupported"));
  await new Promise((resolve) => setTimeout(resolve));
  assert.equal(reader.get().phase, "idle");
});

test("the speed steps through rates, reaches the voice while reading, and a controlling owner decides", () => {
  const { speech, calls } = voice();
  const changes = [];
  const reader = readAloudPrimitive({
    text: "Hi",
    speech,
    rates: [1, 1.5, 2],
    onRateChange: (rate, details) => changes.push([rate, details.reason]),
  });
  reader.api.read();
  reader.api.nextRate();
  reader.api.nextRate();
  assert.equal(reader.get().rate, 2);
  reader.api.nextRate();
  assert.equal(reader.get().rate, 1);
  assert.deepEqual(changes, [
    [1.5, "imperative"],
    [2, "imperative"],
    [1, "imperative"],
  ]);
  assert.deepEqual(
    calls.filter(([name]) => name === "rate").map(([, rate]) => rate),
    [1.5, 2, 1],
  );
  assert.equal(reader.api.setRate(3), false, "a speed outside rates is refused");

  const controlled = readAloudPrimitive({ text: "Hi", speech, rate: 1, onRateChange: () => {} });
  controlled.api.setRate(2);
  assert.equal(controlled.get().rate, 1);
});

test("without pause or a text, Pause and Read aren't offered", () => {
  const { speech } = voice({ pausable: false });
  const reader = readAloudPrimitive({ text: "Hi", speech });
  assert.equal(reader.get().canPause, false);
  reader.api.read();
  assert.equal(reader.api.pause, undefined);
  assert.equal(readAloudPrimitive({ text: "  ", speech }).api.read, undefined);
  assert.equal(readAloudPrimitive({ text: "Hi" }).api.read, undefined);
});

test("one reader speaks at a time, Message's Read aloud included", () => {
  const { speech, runs } = voice();
  const first = readAloudPrimitive({ text: "One", speech });
  const second = readAloudPrimitive({ text: "Two", speech });
  first.api.read();
  second.api.read();
  assert.equal(first.get().phase, "idle");
  assert.equal(runs[0].signal.aborted, true);
  second.api.nextRate();
  const message = messagePrimitive({ text: "Three", speech });
  message.api.readAloud();
  assert.equal(second.get().phase, "idle");
  assert.equal(runs.at(-1).rate, undefined, "Message reads at the voice's own speed, not Read Aloud's");
  first.api.read();
  assert.equal(message.get().speaking, false);
});

test("new text stops what it was reading, and the same text keeps reading", () => {
  const { speech, runs } = voice();
  const reader = readAloudPrimitive({ text: "One", speech });
  reader.api.read();
  reader.setOptions({ text: "One", speech, label: "Listen" });
  assert.equal(reader.get().phase, "reading");
  reader.setOptions({ text: "Two", speech });
  assert.equal(reader.get().phase, "idle");
  assert.equal(runs[0].signal.aborted, true);
});
