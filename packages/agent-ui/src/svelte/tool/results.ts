import type { ToolResult } from "@kind-ui/agent-ui/core";
import { getContext, type Snippet, setContext } from "svelte";

/** Renders a call's result in place of its output code, like a web search's results as Sources. */
export type ToolResultRenderer = Snippet<[ToolResult]>;

type Renderers = Readonly<Record<string, ToolResultRenderer>>;

const key = Symbol("ToolResults");

export const toolResultRenderers = (): (() => Renderers) => getContext<() => Renderers>(key) ?? (() => ({}));

export const provideToolResultRenderers = (renderers: () => Renderers) => setContext(key, renderers);
