import { kbdPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, h } from "vue";

const parts = createParts(kbdPrimitive, { root: "kbd" });

/** A key or a shortcut, like `keys="mod+k"`, as this platform writes it (`⌘K` or `Ctrl+K`), unless you fill its slot. */
export const Kbd = defineComponent({
  name: "Kbd",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Root, attrs, {
        ...slots,
        default: slots.default ?? (({ state }: { state: { text: string } }) => state.text),
      });
  },
}) as unknown as typeof parts.Root;
