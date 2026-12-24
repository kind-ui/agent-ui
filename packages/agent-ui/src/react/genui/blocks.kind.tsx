"use client";

import type { KindFactsBlock, KindTableBlock } from "@kind-ui/agent-ui/experimental/genui/kind";
import { type ComponentType, lazy } from "react";
import { parts, type SurfaceBlocks } from "./surface.js";

type BlockProps = { value: string };

// Each Kind block loads its component on first use, so a surface without one bundles neither.
const kindBlock = <Data,>(load: () => Promise<ComponentType<Data>>) =>
  lazy(async () => {
    const Block = await load();
    return {
      default: ({ value }: BlockProps) => (
        <parts.Block value={value}>{({ data }) => <Block {...(data as Data & object)} />}</parts.Block>
      ),
    };
  });

/**
 * The Kind catalog's blocks, beside `basicBlocks`: `Table` (Data Table) and `Facts`. Pass `kindCatalog` and
 * `kindReaders` from `@kind-ui/agent-ui/experimental/genui/kind` to the Surface with them.
 */
export const kindBlocks: SurfaceBlocks = {
  Table: kindBlock<KindTableBlock>(() =>
    import("../data-table.js").then((module) => module.DataTable as never),
  ),
  Facts: kindBlock<KindFactsBlock>(() => import("../facts.js").then((module) => module.Facts as never)),
};
