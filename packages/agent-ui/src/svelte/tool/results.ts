import type { ToolInputView, ToolResult } from "@kind-ui/agent-ui/core";
import { getContext, type Snippet, setContext } from "svelte";

/** Renders a call's result in place of its output code, like a web search's results as Sources. */
export type ToolResultRenderer = Snippet<[ToolResult]>;
export type ToolResultRendererEntry = ToolResultRenderer | { render: ToolResultRenderer; chrome?: false };

export type ResolvedToolResultRenderer = { render: ToolResultRenderer; chrome: boolean };

export const resolveResultRenderer = (entry: ToolResultRendererEntry): ResolvedToolResultRenderer =>
  typeof entry === "function"
    ? { render: entry, chrome: true }
    : { render: entry.render, chrome: entry.chrome !== false };

/** Renders a call's input in place of its input code, like a search's query in words. */
export type ToolInputRenderer = Snippet<[ToolInputView]>;

type Renderers = {
  results: Readonly<Record<string, ToolResultRendererEntry>>;
  inputs: Readonly<Record<string, ToolInputRenderer | false>>;
};

const key = Symbol("ToolResults");
const NONE: Renderers = { results: {}, inputs: {} };

export const toolResultRenderers = (): (() => Renderers) => getContext<() => Renderers>(key) ?? (() => NONE);

export const provideToolResultRenderers = (renderers: () => Renderers) => setContext(key, renderers);

/** The input renderer for a kind, `false` when it leaves the input out. */
export const inputRenderer = (renderers: Renderers, kind: string | undefined) =>
  kind !== undefined && Object.hasOwn(renderers.inputs, kind) ? renderers.inputs[kind] : undefined;
