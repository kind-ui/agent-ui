"use client";

import { kbdPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps } from "react";

const parts = createParts(kbdPrimitive, { root: "kbd" });

export type KbdProps = ComponentProps<typeof parts.Root>;
const DEFAULT_KBD_CHILDREN: KbdProps["children"] = ({ text }) => text;

/** A key or a shortcut, like `keys="mod+k"`, as this platform writes it (`⌘K` or `Ctrl+K`), unless you pass children. */
export function Kbd({ children = DEFAULT_KBD_CHILDREN, ...props }: KbdProps) {
  return <parts.Root {...props}>{children}</parts.Root>;
}
