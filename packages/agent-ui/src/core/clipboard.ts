import { announce, type PrimitiveContext } from "@ui-sdk/core";
import type { Label } from "./messages.js";

/** What a copy button announces, which every component that copies shares (`messages.copy`). */
export type CopyMessages = {
  /** Announced once the text is on the clipboard. */
  copied: Label;
  /** Announced when the clipboard refused it. */
  copyFailed: Label;
};

export const COPY_MESSAGES: CopyMessages = { copied: "Copied", copyFailed: "Copy failed" };

const COPIED_MS = 2000;

type CopyContext<Key extends string> = Pick<PrimitiveContext<unknown, object, string>, "onDestroy"> & {
  store: { set(state: NoInfer<Record<Key, boolean>>): void };
};

/**
 * Writes text to the clipboard (spec §2 exception: UI SDK has no clipboard utility), sets `key` in state for
 * `COPIED_MS` and announces the outcome in the words `say` gives, English by default. With `html`, apps that paste
 * rich text get that instead. Resolves with whether the write went through.
 */
export function createCopy<Key extends string = "copied">(
  context: CopyContext<Key>,
  key = "copied" as Key,
  say: (key: keyof CopyMessages) => string = (word) => COPY_MESSAGES[word] as string,
): (text: string, html?: string) => Promise<boolean> {
  const setCopied = (copied: boolean) => context.store.set({ [key]: copied } as Record<Key, boolean>);
  let timer: ReturnType<typeof setTimeout> | undefined;
  context.onDestroy(() => clearTimeout(timer));
  return async (text, html) => {
    try {
      if (html === undefined) await navigator.clipboard.writeText(text);
      else {
        const flavor = (type: string, value: string) => ({ [type]: new Blob([value], { type }) });
        await navigator.clipboard.write([
          new ClipboardItem({ ...flavor("text/plain", text), ...flavor("text/html", html) }),
        ]);
      }
    } catch {
      clearTimeout(timer);
      setCopied(false);
      announce(say("copyFailed"), { priority: "polite" });
      return false;
    }
    clearTimeout(timer);
    setCopied(true);
    announce(say("copied"), { priority: "polite" });
    timer = setTimeout(() => setCopied(false), COPIED_MS);
    return true;
  };
}
