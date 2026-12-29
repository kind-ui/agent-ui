import assert from "node:assert/strict";
import { test } from "node:test";
import { checkpointPrimitive } from "@kind-ui/agent-ui/core";
import { alertDialog } from "@ui-sdk/core/alert-dialog";

const host = {
  onRestore: () => {},
  scopes: ["both", "code", "conversation"],
  changes: { files: 3, additions: 12, deletions: 40 },
  laterMessages: 4,
  unrestorableMessages: 2,
};

test("the loss sentence and the note follow the scope", () => {
  const checkpoint = checkpointPrimitive({ ...host, defaultOpen: true });
  const state = () => checkpoint.get();
  assert.equal(state().scope, "both");
  assert.equal(
    state().confirmDescription,
    "Undoes changes to 3 files (+12 \u221240) and removes 4 later messages.",
  );
  assert.equal(state().note, "Code from 2 messages can't be restored.");
  assert.equal(checkpoint.api.setScope("code"), true);
  assert.equal(
    state().confirmDescription,
    "Undoes changes to 3 files (+12 \u221240). The conversation stays.",
  );
  checkpoint.api.setScope("conversation");
  assert.equal(state().confirmDescription, "Removes 4 later messages. The code stays.");
  assert.equal(state().note, "");
  assert.equal(state().outcome, "Restored conversation");
  assert.equal(state().outcomeMeta, "4 messages");
});

test("without a choice or numbers, it reads as 0.8 did", () => {
  const checkpoint = checkpointPrimitive({ onRestore: () => {}, defaultOpen: true });
  const state = checkpoint.get();
  assert.deepEqual(state.scopes, ["both"]);
  assert.equal(state.confirmTitle, "Restore to this point?");
  assert.equal(state.confirmDescription, "Changes after it will be discarded.");
  assert.equal(state.outcome, "Restored");
  assert.equal(checkpoint.api.setScope, undefined);
});

test("setScope and compare are offered only while the dialog is open, and refuse an unknown scope", () => {
  const sources = [];
  const checkpoint = checkpointPrimitive({ ...host, onCompare: ({ source }) => sources.push(source) });
  assert.equal(checkpoint.api.setScope, undefined);
  assert.equal(checkpoint.api.compare, undefined);
  checkpoint.api.setOpen(true);
  assert.equal(checkpoint.api.setScope("everything"), false);
  assert.equal(checkpoint.get().scope, "both");
  checkpoint.api.compare();
  assert.deepEqual(sources, ["programmatic"]);
});

test("a scope the host stops offering falls back to the first it offers", () => {
  const checkpoint = checkpointPrimitive({ ...host, defaultScope: "conversation" });
  assert.equal(checkpoint.get().scope, "conversation");
  checkpoint.setOptions({ ...host, scopes: ["code", "both"] });
  assert.equal(checkpoint.get().scope, "code");
  assert.deepEqual(checkpoint.get().scopes, ["code", "both"]);
});

test("the label shows only when the host passes one; the name stays Checkpoint without it", () => {
  const plain = checkpointPrimitive({ description: "Before editing auth.ts" }).get();
  assert.equal(plain.showsLabel, false);
  assert.equal(plain.label, "Checkpoint");
  const named = checkpointPrimitive({ label: "Checkpoint 3" }).get();
  assert.equal(named.showsLabel, true);
  assert.equal(named.label, "Checkpoint 3");
});

test("a disabled reason blocks opening, including an initial controlled open", () => {
  const disabledReason = "This checkpoint no longer has a snapshot.";
  const checkpoint = checkpointPrimitive({ ...host, disabledReason, open: true });

  assert.equal(checkpoint.api.isOpen(), false);
  assert.equal(checkpoint.api.restore, undefined);
  assert.equal(checkpoint.api.setOpen(true), false);

  const { slots } = checkpointPrimitive;
  const state = checkpoint.get();
  assert.equal(
    slots["disabled-reason"].state(state, checkpoint.part("disabled-reason")).text,
    disabledReason,
  );
  assert.equal(slots.restore.state(state, checkpoint.part("restore")).disabled, true);
  assert.equal(slots.confirm.attrs(state, checkpoint.part("confirm"))["aria-disabled"], "true");
});

test("blocking an open checkpoint closes it without losing a later restore outcome", () => {
  const checkpoint = checkpointPrimitive(host);
  const restore = checkpoint.api.restore;
  checkpoint.api.setOpen(true);
  const disabledReason = "This checkpoint no longer has a snapshot.";
  checkpoint.setOptions({ ...host, disabledReason });

  assert.equal(checkpoint.api.isOpen(), false);
  assert.equal(checkpoint.api.restore, undefined);
  assert.equal(checkpoint.api.setScope, undefined);
  restore();
  assert.equal(checkpoint.api.isOpen(), false);

  checkpoint.setOptions(host);
  assert.equal(checkpoint.api.isOpen(), false);
  assert.equal(typeof checkpoint.api.restore, "function");
  checkpoint.api.setOpen(true);
  assert.equal(checkpoint.api.isOpen(), true);

  checkpoint.setOptions({ ...host, disabledReason, restored: true });
  const state = checkpoint.get();
  assert.equal(checkpoint.api.isOpen(), false);
  assert.equal(checkpointPrimitive.slots["disabled-reason"].present(state), false);
  assert.equal(checkpointPrimitive.slots.restored.present(state), true);
  assert.equal(state.outcome, "Restored code and conversation");
});

test("a blank disabled reason still prevents restore", () => {
  const checkpoint = checkpointPrimitive({ ...host, disabledReason: " " });
  const part = checkpoint.part("disabled-reason");

  assert.equal(checkpoint.api.restore, undefined);
  assert.equal(
    checkpointPrimitive.slots["disabled-reason"].state(checkpoint.get(), part).text,
    "Restore unavailable",
  );
});

test("a blank disabled reason uses the catalog, while a specific host reason wins", () => {
  const messages = { checkpoint: { restoreUnavailable: "Restauration indisponible" } };
  const checkpoint = checkpointPrimitive({ ...host, disabledReason: " ", messages });

  assert.equal(checkpoint.get().disabledReason, "Restauration indisponible");
  checkpoint.setOptions({ ...host, disabledReason: "Instantané expiré", messages });
  assert.equal(checkpoint.get().disabledReason, "Instantané expiré");
});

test("an unavailable scope stays listed with its reason, and the choice skips it", () => {
  const unavailableScopes = { both: "The code snapshot expired." };
  const checkpoint = checkpointPrimitive({
    onRestore: () => {},
    scopes: ["both", "conversation"],
    unavailableScopes,
  });
  assert.equal(checkpoint.get().scope, "conversation");
  const { options } = checkpoint.api.scopeState(checkpoint.get());
  assert.deepEqual(options, [
    { value: "both", label: "Code and conversation", disabled: true, reason: "The code snapshot expired." },
    { value: "conversation", label: "Conversation only", disabled: false, reason: "" },
  ]);
  checkpoint.setOptions({
    onRestore: () => {},
    scopes: ["both", "conversation"],
    unavailableScopes,
    open: true,
  });
  assert.equal(checkpoint.api.setScope("both"), false);
  assert.equal(checkpoint.get().scope, "conversation");
  checkpoint.destroy();
});

function openCheckpoint(t, options) {
  const checkpoint = checkpointPrimitive({ defaultOpen: true, ...options });
  const { controller } = checkpoint.api.dialogState(checkpoint.get());
  t.after(() => checkpoint.destroy());
  // UI SDK only attaches the controller on the client. The dialog has no DOM parts in these tests.
  globalThis.document = new EventTarget();
  try {
    const dialog = alertDialog({ controller, defaultOpen: true });
    t.after(() => dialog.destroy());
  } finally {
    delete globalThis.document;
  }
  t.after(checkpoint.api.bindDialog());
  globalThis.requestAnimationFrame = (callback) => {
    callback(0);
    return 0;
  };
  try {
    checkpoint.api.bindRoot();
  } finally {
    delete globalThis.requestAnimationFrame;
  }
  return { checkpoint, controller };
}

test("custom restore choices use their labels and pass the selected id to onRestore", async (t) => {
  const calls = [];
  const options = {
    restoreChoices: [
      { id: "review", label: "Review only" },
      { id: "snapshot-2", label: "Saved snapshot", description: "Keeps untracked files." },
    ],
    onRestore: (id) => calls.push(id),
  };
  const { checkpoint, controller } = openCheckpoint(t, options);
  const { options: radios } = checkpoint.api.scopeState(checkpoint.get());
  assert.deepEqual(
    radios.map(({ value, label, description }) => [value, label, description]),
    [
      ["review", "Review only", undefined],
      ["snapshot-2", "Saved snapshot", "Keeps untracked files."],
    ],
  );
  assert.equal(checkpoint.api.setScope("both"), false);
  assert.equal(checkpoint.api.setScope("snapshot-2"), true);
  checkpoint.api.confirm();
  await new Promise(setImmediate);
  assert.deepEqual(calls, ["snapshot-2"]);
  assert.equal(controller.isOpen(), false);
});

test("a legacy restore still receives its scope and closes when its promise settles", async (t) => {
  const calls = [];
  const work = Promise.withResolvers();
  const { checkpoint, controller } = openCheckpoint(t, {
    ...host,
    onRestore: (details) => {
      calls.push(details);
      return work.promise;
    },
  });
  checkpoint.api.setScope("code");
  checkpoint.api.confirm();
  checkpoint.api.confirm();
  assert.deepEqual(calls, [{ scope: "code", source: "programmatic" }]);
  assert.equal(controller.isOpen(), true);
  work.resolve();
  await new Promise(setImmediate);
  assert.equal(controller.isOpen(), false);
});

test("controlled restores wait for the host even when restoring starts after the callback returns", async (t) => {
  const calls = [];
  const options = { ...host, restoring: false, onRestore: (details) => void calls.push(details.scope) };
  const { checkpoint, controller } = openCheckpoint(t, options);
  checkpoint.api.confirm();
  await new Promise(setImmediate);
  assert.equal(controller.isOpen(), true);
  const assertBusy = () => {
    const state = checkpoint.get();
    assert.equal(checkpoint.api.dialogState(state).dismissible, false);
    assert.equal(
      checkpointPrimitive.slots.confirm.attrs(state, checkpoint.part("confirm"))["aria-disabled"],
      "true",
    );
    assert.equal(checkpoint.api.setScope, undefined);
    checkpoint.api.confirm();
    checkpoint.api.cancel();
    assert.equal(controller.isOpen(), true);
    assert.deepEqual(calls, ["both"]);
  };
  assertBusy();
  checkpoint.setOptions({ ...options, restoring: true });
  assertBusy();

  checkpoint.setOptions(options);
  await new Promise(setImmediate);
  assert.equal(controller.isOpen(), true);
  assert.equal(checkpoint.api.dialogState(checkpoint.get()).dismissible, true);
  checkpoint.api.setScope("conversation");
  checkpoint.api.confirm();
  assert.deepEqual(calls, ["both", "conversation"]);

  checkpoint.setOptions({ ...options, restored: true });
  await new Promise(setImmediate);
  assert.equal(controller.isOpen(), false);
});

test("disabling a host-managed restore clears its wait, and success ends busy", async (t) => {
  let calls = 0;
  const options = { onRestore: () => calls++, restoring: false };
  const { checkpoint, controller } = openCheckpoint(t, options);
  checkpoint.api.confirm();
  await new Promise(setImmediate);
  checkpoint.setOptions({ ...options, disabledReason: "Unavailable" });
  await new Promise(setImmediate);
  assert.equal(controller.isOpen(), false);
  checkpoint.setOptions(options);
  checkpoint.api.setOpen(true);
  checkpoint.api.confirm();
  assert.equal(calls, 2);
  checkpoint.setOptions({ ...options, restored: true, restoring: true });
  await new Promise(setImmediate);
  assert.equal(checkpoint.get().pending, false);
});

test("an already restoring checkpoint blocks confirmation until the host clears its flag", (t) => {
  let calls = 0;
  const options = { onRestore: () => calls++, restoring: true };
  const { checkpoint, controller } = openCheckpoint(t, options);
  checkpoint.api.confirm();
  checkpoint.api.cancel();
  assert.equal(calls, 0);
  assert.equal(controller.isOpen(), true);
  checkpoint.setOptions({ ...options, restoring: false });
  checkpoint.api.confirm();
  assert.equal(calls, 1);
});

test("an empty choice list cannot restore, and duplicate ids name only one radio", (t) => {
  let calls = 0;
  const options = { onRestore: () => calls++, restoreChoices: [] };
  const { checkpoint } = openCheckpoint(t, options);
  checkpoint.api.confirm();
  assert.equal(calls, 0);
  checkpoint.setOptions({
    ...options,
    restoreChoices: [
      { id: "review", label: "Review only" },
      { id: "review", label: "Duplicate" },
    ],
  });
  assert.deepEqual(
    checkpoint.api.scopeState(checkpoint.get()).options.map(({ value, label }) => [value, label]),
    [["review", "Review only"]],
  );
});
