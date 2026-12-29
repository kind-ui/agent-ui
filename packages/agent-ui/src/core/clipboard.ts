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

/** What a copy button writes: plain text, with `html` beside it for apps that paste rich text. */
export type ClipboardData = { text: string; html?: string | undefined };

export type ClipboardConfig = {
  /**
   * Writes in place of `navigator.clipboard`, as a desktop shell's own clipboard does. Throw or reject to report a
   * failed copy.
   */
  write?: ((data: ClipboardData) => void | Promise<void>) | undefined;
  /** Called when a copy fails, with what was thrown, after the button announces it. */
  onError?: ((error: unknown, data: ClipboardData) => void) | undefined;
};

let config: ClipboardConfig = {};

/**
 * Sets how every copy button on the page writes and reports failures: Message, Code Block, Markdown Table, Terminal
 * and the rest. Returns a function that puts the previous configuration back.
 */
export function configureClipboard(next: ClipboardConfig): () => void {
  const previous = config;
  config = next;
  return () => {
    if (config === next) config = previous;
  };
}

async function writeClipboard({ text, html }: ClipboardData): Promise<void> {
  if (html === undefined) return navigator.clipboard.writeText(text);
  const flavor = (type: string, value: string) => ({ [type]: new Blob([value], { type }) });
  await navigator.clipboard.write([
    new ClipboardItem({ ...flavor("text/plain", text), ...flavor("text/html", html) }),
  ]);
}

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
    const data: ClipboardData = html === undefined ? { text } : { text, html };
    const { write = writeClipboard, onError } = config;
    try {
      await write(data);
    } catch (error) {
      clearTimeout(timer);
      setCopied(false);
      announce(say("copyFailed"), { priority: "polite" });
      onError?.(error, data);
      return false;
    }
    clearTimeout(timer);
    setCopied(true);
    announce(say("copied"), { priority: "polite" });
    timer = setTimeout(() => setCopied(false), COPIED_MS);
    return true;
  };
}
