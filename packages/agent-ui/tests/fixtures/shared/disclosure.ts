import type { MotionMode } from "@kind-ui/agent-ui/core";

/**
 * The `?c=step&case=disclosure` page: a closed step whose content is an answer with code, a table and a list, around
 * a nested step. `?scope=` puts it in an element with that `data-kind-motion`, `?motion=` sets the outer step's own.
 */
export const disclosure = (params: URLSearchParams) => ({
  scope: params.get("scope") ?? undefined,
  motion: (params.get("motion") as MotionMode | null) ?? undefined,
});
