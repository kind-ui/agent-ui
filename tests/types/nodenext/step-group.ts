import type { StepGroupHeaderOptions, StepGroupOptions } from "@kind-ui/agent-ui/core";

// Neither options type requires `controls`: a group or header that holds its own rows passes none.
export const group: StepGroupOptions = { items: [] };
export const header: StepGroupHeaderOptions = { count: 2 };
export const beside: StepGroupHeaderOptions = { count: 2, controls: "row-a row-b" };
