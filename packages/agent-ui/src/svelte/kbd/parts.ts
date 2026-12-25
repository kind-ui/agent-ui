import { kbdPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(kbdPrimitive, { root: "kbd" });
