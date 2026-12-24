"use client";

import { type NodeRef, surfacePrimitive } from "@kind-ui/agent-ui/experimental/genui/surface";
import { createParts } from "@ui-sdk/react/primitive";
import { type ComponentProps, type ComponentType, createContext, memo, Suspense, useContext } from "react";
import { TypingIndicator } from "../typing-indicator.js";
import { basicBlocks } from "./blocks.basic.js";

export const parts = createParts(surfacePrimitive, {
  root: "div",
  pending: "div",
  text: "div",
  image: "img",
  icon: "span",
  video: "video",
  "audio-player": "audio",
  row: "div",
  column: "div",
  list: "div",
  "list-item": "div",
  card: "div",
  tabs: "div",
  modal: "div",
  divider: "div",
  button: "button",
  "text-field": "div",
  "check-box": "div",
  "choice-picker": "div",
  slider: "div",
  "date-time-input": "div",
  block: "div",
  error: "p",
});

/**
 * The component that renders each block type, given its node's key as `value`: `basicBlocks` for the basic
 * catalog, beside a catalog's own. A block may be `lazy`; it renders once it loads.
 */
export type SurfaceBlocks = Readonly<Record<string, ComponentType<{ value: string }>>>;

// No default here: this module and the block map import each other.
const Blocks = createContext<SurfaceBlocks | undefined>(undefined);

export type SurfaceProps = Omit<ComponentProps<typeof parts.Root>, "children"> & {
  /**
   * The blocks to render, by component type.
   * @default basicBlocks
   */
  blocks?: SurfaceBlocks;
};

/**
 * A generated answer from an A2UI surface's messages: the agent's components as Agent UI blocks, the person's
 * input bound to its data, and buttons that send their events through `onAction`.
 */
export function Surface({ blocks = basicBlocks, ...props }: SurfaceProps) {
  return (
    <Blocks.Provider value={blocks}>
      <parts.Root {...props}>
        {({ root, generation }) => (
          <>
            {root ? <SurfaceNode key={generation} node={root} /> : null}
            <parts.Pending>
              <TypingIndicator label="Generating" />
            </parts.Pending>
          </>
        )}
      </parts.Root>
    </Blocks.Provider>
  );
}

/** One node of a surface, rendered by the block its type names, or the error that took its place. */
export const SurfaceNode = memo(function SurfaceNode({ node }: { node: NodeRef }) {
  const blocks = useContext(Blocks) ?? basicBlocks;
  const Block = Object.hasOwn(blocks, node.type) ? blocks[node.type] : undefined;
  return (
    <>
      {Block ? (
        <Suspense fallback={null}>
          <Block value={node.key} />
        </Suspense>
      ) : null}
      <parts.Error value={node.key}>{({ label }) => label}</parts.Error>
    </>
  );
});

/** Renders child nodes, as Row, Column and Card do. */
export function SurfaceNodes({ nodes }: { nodes: readonly NodeRef[] }) {
  return nodes.map((node) => <SurfaceNode key={node.key} node={node} />);
}
