import { kbdPrimitive } from "@kind-ui/agent-ui/core";
import type { ComponentProps } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { omit } from "solid-js";

const parts = createParts(kbdPrimitive, { root: "kbd" });

export type KbdProps = ComponentProps<typeof parts.Root>;

/** A key or a shortcut, like `keys="mod+k"`, as this platform writes it (`⌘K` or `Ctrl+K`), unless you pass children. */
export function Kbd(props: KbdProps) {
  return (
    <parts.Root {...omit(props, "children")}>
      {props.children ?? ((state: { text: string }) => state.text)}
    </parts.Root>
  );
}
