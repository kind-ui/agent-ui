import type { KindFactsBlock, KindTableBlock } from "@kind-ui/agent-ui/experimental/genui/kind";
import { part, type SurfaceBlock, type SurfaceBlocks, type SurfaceDrawn, write } from "./surface.js";

// Each Kind block loads its element on first use, so a surface without one bundles neither. The block's element
// sits in the surface's `block` part, which carries the node's accessibility.
const kindBlock =
  (tag: string, load: () => Promise<() => void>): SurfaceBlock =>
  (key, drawing) => {
    const el = part("kind-surface-block", key);
    let inner: HTMLElement | undefined;
    const update = () => {
      const { nodes } = drawing.state();
      const view = Object.hasOwn(nodes, key) ? nodes[key] : undefined;
      if (!inner || !view || view.error !== undefined) return;
      for (const [name, value] of Object.entries(view.data as KindTableBlock | KindFactsBlock))
        write(inner, name, value);
    };
    void load().then((define) => {
      define();
      inner = document.createElement(tag);
      update();
      el.append(inner);
    });
    return { element: el, update } satisfies SurfaceDrawn;
  };

/**
 * The Kind catalog's blocks, beside `basicBlocks`: `Table` (`kind-data-table`) and `Facts` (`kind-facts`). Set
 * `kindCatalog` and `kindReaders` from `@kind-ui/agent-ui/experimental/genui/kind` on the surface with them.
 */
export const kindBlocks: SurfaceBlocks = {
  Table: kindBlock("kind-data-table", () =>
    import("../data-table.js").then((module) => module.defineDataTable),
  ),
  Facts: kindBlock("kind-facts", () => import("../facts.js").then((module) => module.defineFacts)),
};
