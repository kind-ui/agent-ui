import { registerShortcut, type ShortcutOptions } from "@ui-sdk/core/shortcuts";

/** What a component hands your keymap to run when its keys are pressed. */
export type ShortcutCommand = {
  /** Runs what the shortcut does, like opening the search. Does nothing while the component can't. */
  run: (event?: KeyboardEvent) => void;
  /** What it does, for a command palette or a keymap's settings, like "Search chats". */
  description: string;
  /** The `keys` of the binding, if it has any. */
  keys: string | undefined;
};

/** A shortcut your app binds in its own keymap, so people can change its keys or run it from a command palette. */
export type ShortcutBinding = {
  /**
   * The keys, in UI SDK's shortcut syntax, like `"mod+k"`, shown in hints and `aria-keyshortcuts`. Nothing listens
   * for them: your keymap does.
   */
  keys?: string;
  /**
   * Adds the command to your keymap or command palette, and returns a function that removes it. Without it, nothing
   * is bound, and you open the component through its own options or `api`.
   */
  register?: (command: ShortcutCommand) => () => void;
};

/**
 * A component's keyboard shortcut: keys it listens for on the page, `false` for none, or a binding your app's keymap
 * runs.
 */
export type ShortcutOption = string | false | ShortcutBinding;

/**
 * The option schema's kind for a `shortcut`: an attribute holds keys, or `"false"` for none, and a binding set as a
 * property stays an object (Web Components keep objects set on a parser's property; Vue checks no type).
 */
export const shortcutAttribute = (attribute: string | null): ShortcutOption | undefined =>
  attribute === "false" ? false : (attribute ?? undefined);

/** The keys a shortcut shows, or `undefined` without any. */
export const shortcutKeys = (option: ShortcutOption | null | undefined): string | undefined =>
  (typeof option === "string" ? option : option ? option.keys : undefined) || undefined;

/**
 * Binds a component's shortcut: page keys through UI SDK's `registerShortcut`, read on each press, or a binding's
 * `register`. Call `refresh` when the option may have changed; the result removes either.
 */
export function bindShortcut(
  read: () => ShortcutOption | null | undefined,
  run: (event?: KeyboardEvent) => void,
  options: ShortcutOptions & { description: string },
): (() => void) & { refresh: () => void } {
  const unregister = registerShortcut(
    () => {
      const option = read();
      return typeof option === "string" ? option || undefined : undefined;
    },
    run,
    options,
  );
  let bound: ShortcutBinding | undefined;
  let release: (() => void) | undefined;
  const refresh = () => {
    const option = read();
    const next = typeof option === "object" && option?.register ? option : undefined;
    // A binding written inline is a new object each render, so it's bound again only when what it holds changes.
    if (next === bound || (next && bound && next.register === bound.register && next.keys === bound.keys))
      return;
    release?.();
    bound = next;
    release = next?.register?.({
      run: (event) => {
        if (options.when?.() !== false) run(event);
      },
      description: options.description,
      keys: next.keys || undefined,
    });
  };
  refresh();
  return Object.assign(
    () => {
      unregister();
      release?.();
      release = bound = undefined;
    },
    { refresh },
  );
}
