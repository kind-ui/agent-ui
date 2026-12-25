import type { SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { formatShortcut } from "@ui-sdk/core/shortcuts";
import { definePrimitive } from "../define-primitive.js";

export type KbdOptions = {
  /**
   * The keys, in UI SDK's shortcut syntax, like `"mod+k"` or `"?"`. Shown as this platform writes them: `⌘K` on
   * a Mac, `Ctrl+K` elsewhere.
   */
  keys?: string;
};

export type KbdState = {
  keys: string | undefined;
  /** The `keys` as this platform shows them. Empty until the root binds, so a server renders none. */
  text: string;
};

type KbdApi = Record<never, never>;

type KbdSlots = { root: SlotDefinition<KbdState, KbdApi, BaseSlotProps, { text: string }> };

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type KbdPrimitive = ReturnType<typeof definePrimitive<KbdOptions, KbdState, KbdApi, KbdSlots>>;

const keysOf = (options: KbdOptions) => ({ keys: options.keys?.trim() || undefined });

/**
 * A key or a shortcut, as this platform writes it, in a `kbd`. The words depend on the platform, so they're written as
 * the root binds: server markup holds the element and no text. It's content: it offers agents nothing, and the
 * control it describes carries `aria-keyshortcuts`.
 */
export const kbdPrimitive: KbdPrimitive = definePrimitive<KbdOptions, KbdState, KbdApi, KbdSlots>({
  name: "kind-kbd",
  options: { keys: "string" },
  state: (options) => ({ ...keysOf(options), text: "" }),
  sync: keysOf,
  api: () => ({}),
  slots: (slot) => ({
    root: slot<BaseSlotProps, { text: string }>({
      state: (state) => ({ text: state.text }),
      attrs: (state) => ({ "data-kind-kbd": "", translate: "no", "data-keys": state.keys }),
      bind: (_el, { store }) => {
        const show = () => {
          const { keys, text } = store.get();
          const next = keys ? formatShortcut(keys) : "";
          if (next !== text) store.set({ text: next });
        };
        show();
        return store.subscribe(show);
      },
    }),
  }),
});
