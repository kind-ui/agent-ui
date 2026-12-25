import type { ShortcutsSheetItem, SpeechOutput } from "@kind-ui/agent-ui/core";
import { registerShortcut, shortcuts } from "@ui-sdk/core/shortcuts";
import { expose } from "./expose.js";

export const readAloudText = "Retries now back off. Failed batches are kept and sent again on the next run.";

export const sheetItems: ShortcutsSheetItem[] = [
  { keys: "enter", description: "Send", group: "composer" },
  { keys: "shift+enter", description: "New line", group: "composer" },
];

export const sheetGroupLabels = { composer: "Composer", chats: "Chats" };

/** Registers a shortcut with a description in an active scope, as a host's own would, so the sheet lists it. */
export function registerPageShortcut() {
  const unregister = registerShortcut("mod+shift+o", () => {}, { description: "New chat", scope: "chats" });
  shortcuts.setScope("chats", true);
  return () => {
    shortcuts.setScope("chats", false);
    unregister();
  };
}

/**
 * Speech that reads nothing: it records each call and finishes when the test calls `kindSpeech.finish()`, or when
 * reading stops. `fail()` rejects the reading in progress.
 */
export function fakeSpeech(): SpeechOutput {
  const calls: string[] = [];
  let settle: { resolve: () => void; reject: (error: Error) => void } | undefined;
  expose({
    kindSpeech: {
      calls,
      finish: () => settle?.resolve(),
      fail: () => settle?.reject(new Error("voice failed")),
    },
  });
  return {
    speak: (text, signal, options) =>
      new Promise<void>((resolve, reject) => {
        calls.push(`speak:${text}`, `start:${options?.rate ?? 1}`);
        settle = { resolve, reject };
        signal.addEventListener("abort", () => resolve(), { once: true });
      }),
    pause: () => calls.push("pause"),
    resume: () => calls.push("resume"),
    setRate: (rate) => calls.push(`rate:${rate}`),
  };
}
