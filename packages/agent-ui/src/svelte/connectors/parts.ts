import { connectorsPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(connectorsPrimitive, { root: "div", trigger: "span", content: "div" });
