import assert from "node:assert/strict";
import { test } from "node:test";
import { dictationButtonPrimitive } from "@kind-ui/agent-ui/core";

/** A source the test drives: `push` reports an event, and the iterator ends once `end` runs after an abort. */
const fakeSource = () => {
  const fake = { signal: undefined, queue: [], wake: () => {}, ended: false };
  fake.push = (event) => {
    fake.queue.push(event);
    fake.wake();
  };
  fake.end = () => {
    fake.ended = true;
    fake.wake();
  };
  fake.source = {
    async *start(signal) {
      fake.signal = signal;
      for (;;) {
        const next = fake.queue.shift();
        if (next) yield next;
        else if (fake.ended) return;
        else await new Promise((resolve) => (fake.wake = resolve));
      }
    },
  };
  return fake;
};

const tick = () => new Promise((resolve) => setTimeout(resolve));

const setup = () => {
  const fake = fakeSource();
  const texts = [];
  const instance = dictationButtonPrimitive({
    source: fake.source,
    onText: (text, details) => texts.push([text, details]),
  });
  return { fake, texts, instance };
};

test("disabled blocks starting, while a loading microphone can still be canceled", () => {
  const phases = [];
  const onPhaseChange = (phase) => phases.push(phase);
  const instance = dictationButtonPrimitive({ phase: "idle", disabled: true, onPhaseChange });
  assert.equal(instance.api.start, undefined);
  assert.equal(instance.api.pressStart(), false);
  instance.setOptions({ phase: "loading", disabled: true, onPhaseChange });
  assert.equal(instance.api.statusState(instance.get()).text, "Starting microphone");
  assert.equal(instance.api.stop, undefined);
  assert.equal(instance.api.cancel(), true);
  assert.deepEqual(phases, ["idle"]);
});

test("Stop sends the final text once, after the source ends, and never the interim text", async () => {
  const { fake, texts, instance } = setup();
  instance.api.start();
  await tick();
  fake.push({ text: " Hello", final: true });
  fake.push({ text: "wor", final: false });
  fake.push({ level: 0.5 });
  await tick();
  assert.equal(instance.get().interim, "wor");
  instance.api.stop();
  assert.equal(instance.get().phase, "transcribing");
  assert.equal(instance.get().levels.at(-1), 0.5, "the waveform holds its levels while transcribing");
  assert.equal(fake.signal.aborted, true);
  fake.push({ text: " world", final: true });
  fake.end();
  await tick();
  assert.equal(instance.get().phase, "idle");
  assert.equal(instance.get().levels.at(-1), 0);
  assert.deepEqual(
    texts.map(([text, details]) => [text, details.reason]),
    [["Hello world", "imperative"]],
  );
  instance.destroy();
});

test("Cancel sends nothing, even once the source reports more", async () => {
  const { fake, texts, instance } = setup();
  instance.api.start();
  fake.push({ text: "Hello", final: true });
  await tick();
  instance.api.cancel();
  assert.equal(instance.get().phase, "idle");
  assert.equal(fake.signal.reason, "cancel");
  fake.push({ text: "late", final: true });
  fake.end();
  await tick();
  assert.deepEqual(texts, []);
  instance.destroy();
});

test("an error shows its words, sends nothing and offers start again", async () => {
  const { fake, texts, instance } = setup();
  instance.api.start();
  assert.equal(instance.api.start, undefined);
  fake.push({ error: "denied" });
  await tick();
  assert.equal(instance.get().phase, "error");
  assert.equal(instance.get().error, "Microphone blocked");
  assert.equal(typeof instance.api.start, "function");
  assert.deepEqual(texts, []);
  instance.destroy();
});

test("without a source, nothing is offered", () => {
  const instance = dictationButtonPrimitive({});
  assert.equal(instance.api.start, undefined);
  instance.destroy();
});

test("dropping the source while listening cancels it", async () => {
  const { fake, texts, instance } = setup();
  instance.api.start();
  await tick();
  instance.setOptions({});
  assert.equal(fake.signal.reason, "cancel");
  assert.equal(instance.get().phase, "idle");
  fake.push({ text: "late", final: true });
  fake.end();
  await tick();
  assert.deepEqual(texts, []);
  instance.destroy();
});

test("a bar count that isn't finite falls back to the default", () => {
  for (const bars of [Number.NaN, Number.POSITIVE_INFINITY]) {
    const instance = dictationButtonPrimitive({ bars });
    assert.equal(instance.get().levels.length, 128);
    instance.destroy();
  }
});

test("with phase, the host owns recording: presses ask for a phase and the waveform follows level", () => {
  const asked = [];
  const options = { phase: "idle", onPhaseChange: (phase, details) => asked.push([phase, details.reason]) };
  const instance = dictationButtonPrimitive(options);
  const { slots } = dictationButtonPrimitive;
  assert.equal(slots.start.present(instance.get(), instance.part("start")), true);
  assert.equal(instance.api.start(), true);
  assert.equal(instance.get().phase, "idle", "the host's phase stands until it changes it");
  instance.setOptions({ ...options, phase: "listening", interim: "Hel" });
  instance.setOptions({ ...options, phase: "listening", interim: "Hello", level: 0.4 });
  instance.setOptions({ ...options, phase: "listening", interim: "Hello", level: 0.8 });
  assert.deepEqual(instance.get().levels.slice(-2), [0.4, 0.8]);
  assert.equal(instance.get().interim, "Hello");
  assert.equal(instance.api.stop(), true);
  instance.setOptions({ ...options, phase: "transcribing" });
  assert.equal(instance.api.cancel(), true);
  instance.setOptions({ ...options, phase: "error", error: "Model not downloaded" });
  assert.equal(instance.get().error, "Model not downloaded");
  assert.deepEqual(asked, [
    ["listening", "imperative"],
    ["transcribing", "imperative"],
    ["idle", "imperative"],
  ]);
  instance.destroy();
});

test("a source-driven dictation reports each phase it moves through", async () => {
  const fake = fakeSource();
  const phases = [];
  const instance = dictationButtonPrimitive({
    source: fake.source,
    onPhaseChange: (phase, details) => phases.push([phase, details.reason]),
  });
  instance.api.start();
  await tick();
  instance.api.stop();
  fake.end();
  await tick();
  assert.deepEqual(phases, [
    ["listening", "imperative"],
    ["transcribing", "imperative"],
    ["idle", "source-end"],
  ]);
  instance.destroy();
});
