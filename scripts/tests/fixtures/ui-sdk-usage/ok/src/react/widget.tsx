import { widgetPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";

export const Widget = createParts(widgetPrimitive, { root: "div" });

const DEFAULT_ITEM = (item: string) => <li>{item}</li>;
export const List = ({ renderItem = DEFAULT_ITEM, size = 2, ids = [] }) => ids.slice(size).map(renderItem);
