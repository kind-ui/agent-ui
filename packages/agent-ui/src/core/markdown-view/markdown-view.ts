import type { SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import type { Diagram, Highlight } from "../code-block/code-block.js";
import { definePrimitive } from "../define-primitive.js";
import {
  createMarkdownEngine,
  type MarkdownBlock,
  type MarkdownEngine,
  type MarkdownExtension,
} from "../markdown/index.js";
import type { Typeset } from "../markdown-math/markdown-math.js";
import { type LabelOptions, translatorFor } from "../messages.js";
import type { MarkdownComponentMap } from "./components.js";
import { MARKDOWN_MESSAGES, type MarkdownMessages } from "./messages.js";

export type MarkdownOptions = LabelOptions<MarkdownMessages> & {
  /** The markdown to show, so far. Appending parses only the blocks that changed. */
  source?: string;
  /**
   * Whether `source` is still growing, so the last block is repaired before it renders.
   * @default false
   */
  streaming?: boolean;
  /** Passed to each code block to color its code. A new function doesn't color code already shown again. */
  highlight?: Highlight;
  /**
   * Syntax beyond GitHub Flavored Markdown, read once when the view mounts: `math()` from
   * `@kind-ui/agent-ui/markdown/math` and `mermaid()` from `@kind-ui/agent-ui/markdown/mermaid`. Each loads its
   * renderer when its first block shows. Pass the same list to an `engine` of your own.
   */
  extensions?: MarkdownExtension[];
  /**
   * What renders a link, an image, inline code or a code block instead of the default, by `link`, `image`,
   * `inlineCode` and `code`. Define each one outside the component that passes it: a new one renders every block
   * again, a new object with the same ones renders none.
   */
  components?: MarkdownComponentMap;
  /**
   * Parses `source`, read once when the view mounts; pass your own to read its `stats()`.
   * @default createMarkdownEngine({ extensions })
   */
  engine?: MarkdownEngine;
};

export type MarkdownState = {
  /** The `engine` option, or the view's own. */
  engine: MarkdownEngine;
  /** The engine's blocks for `source`: final ones keep their object across appends. */
  blocks: MarkdownBlock[];
  /** The `streaming` option. */
  streaming: boolean;
  /** The `highlight` option. */
  highlight: Highlight | undefined;
  /** Typesets math, from the extensions. */
  typeset: Typeset | undefined;
  /** Draws code in these languages, from the extensions. */
  diagrams: Record<string, Diagram>;
  /** The `components` option. A new object holding the same components keeps the earlier one. */
  components: MarkdownComponentMap;
  /** Each code block's name. */
  codeLabel: string;
  /** Each table's name. */
  tableLabel: string;
};

type MarkdownPublic = Omit<MarkdownState, "engine">;

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type MarkdownViewPrimitive = ReturnType<
  typeof definePrimitive<
    MarkdownOptions,
    MarkdownState,
    Record<never, never>,
    { root: SlotDefinition<MarkdownState, Record<never, never>, BaseSlotProps, MarkdownPublic> }
  >
>;

const NO_COMPONENTS: MarkdownComponentMap = {};
const COMPONENT_KEYS = ["link", "image", "inlineCode", "code", "heading", "list", "table"] as const;

const sameComponents = (a: MarkdownComponentMap, b: MarkdownComponentMap) =>
  COMPONENT_KEYS.every((key) => a[key] === b[key]);

const labelsOf = (options: MarkdownOptions) => {
  const t = translatorFor(MARKDOWN_MESSAGES, options);
  return { codeLabel: t("code"), tableLabel: t("table") };
};

export const markdownViewPrimitive: MarkdownViewPrimitive = definePrimitive({
  name: "kind-markdown",
  options: {
    source: "string",
    streaming: "boolean",
    highlight: "value",
    extensions: "value",
    engine: "value",
    components: "value",
    messages: "value",
    labels: "value",
  },
  state: (options: MarkdownOptions): MarkdownState => {
    const extensions = options.extensions ?? [];
    const engine = options.engine ?? createMarkdownEngine({ extensions });
    return {
      engine,
      blocks: engine.set(options.source ?? "", options.streaming ?? false),
      streaming: options.streaming ?? false,
      highlight: options.highlight,
      typeset: extensions.find((extension) => extension.typeset)?.typeset,
      // No prototype, so a code block's language can't name one of `Object`'s methods.
      diagrams: Object.assign(Object.create(null), ...extensions.map((extension) => extension.diagrams)),
      components: options.components ?? NO_COMPONENTS,
      ...labelsOf(options),
    };
  },
  sync: (options: MarkdownOptions) => ({
    streaming: options.streaming ?? false,
    highlight: options.highlight,
    ...labelsOf(options),
  }),
  api: (context) => {
    const { engine } = context.store.get();
    let { source = "", streaming = false } = context.options();
    context.onOptions((options) => {
      const components = options.components ?? NO_COMPONENTS;
      if (!sameComponents(components, context.store.get().components)) context.store.set({ components });
      const next = { source: options.source ?? "", streaming: options.streaming ?? false };
      if (next.source === source && next.streaming === streaming) return;
      ({ source, streaming } = next);
      context.store.set({ blocks: engine.set(source, streaming) });
    });
    return {};
  },
  slots: (slot) => ({
    root: slot<BaseSlotProps, MarkdownPublic>({
      state: (state) => ({
        blocks: state.blocks,
        streaming: state.streaming,
        highlight: state.highlight,
        typeset: state.typeset,
        diagrams: state.diagrams,
        components: state.components,
        codeLabel: state.codeLabel,
        tableLabel: state.tableLabel,
      }),
      attrs: (state) => ({ "data-streaming": state.streaming ? "" : undefined }),
    }),
  }),
});
