import type { SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { definePrimitive } from "../define-primitive.js";

/** Typesets TeX as markup, rejecting a formula it can't read. `math()` from `@kind-ui/agent-ui/markdown/math` is one. */
export type Typeset = (tex: string, display: boolean) => Promise<string>;

export type MarkdownMathOptions = {
  /** The formula's TeX. */
  tex?: string;
  /**
   * Shows the formula on its own line.
   * @default false
   */
  display?: boolean;
  typeset?: Typeset;
};

export type MarkdownMathState = {
  tex: string;
  display: boolean;
  typeset: Typeset | undefined;
  /** Why the formula couldn't be typeset, while its source shows instead. */
  error: string | undefined;
};

export type MarkdownMathApi = { bindRoot: (el: HTMLElement) => () => void };

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type MarkdownMathPrimitive = ReturnType<
  typeof definePrimitive<
    MarkdownMathOptions,
    MarkdownMathState,
    MarkdownMathApi,
    { root: SlotDefinition<MarkdownMathState, MarkdownMathApi, BaseSlotProps, Record<never, never>> }
  >
>;

const presentation = (options: MarkdownMathOptions) => ({
  tex: options.tex ?? "",
  display: options.display ?? false,
  typeset: options.typeset,
});

/** A formula in Markdown. Its element's content is the typeset markup, or the delimited source until then. */
export const markdownMathPrimitive: MarkdownMathPrimitive = definePrimitive({
  name: "kind-markdown-math",
  options: { tex: "string", display: "boolean", typeset: "value" },
  state: (options: MarkdownMathOptions): MarkdownMathState => ({
    ...presentation(options),
    error: undefined,
  }),
  sync: presentation,
  api: (context): MarkdownMathApi => ({
    bindRoot: (el) => {
      let drawn: Pick<MarkdownMathState, "tex" | "display" | "typeset"> | undefined;
      const draw = () => {
        const { tex, display, typeset } = context.store.get();
        if (drawn?.tex === tex && drawn.display === display && drawn.typeset === typeset) return;
        const current = { tex, display, typeset };
        drawn = current;
        el.textContent = display ? `$$${tex}$$` : `$${tex}$`;
        typeset?.(tex, display).then(
          (markup) => {
            if (drawn !== current) return;
            el.innerHTML = markup;
            if (context.store.get().error !== undefined) context.store.set({ error: undefined });
          },
          (error: unknown) => {
            if (drawn === current)
              context.store.set({ error: error instanceof Error ? error.message : String(error) });
          },
        );
      };
      draw();
      const unsubscribe = context.store.subscribe(draw);
      return () => {
        unsubscribe();
        drawn = undefined;
      };
    },
  }),
  slots: (slot) => ({
    root: slot({
      attrs: (state) => ({
        "data-display": state.display ? "" : undefined,
        "data-error": state.error === undefined ? undefined : "",
        title: state.error,
      }),
      bind: (el, { api }) => api.bindRoot(el),
    }),
  }),
});
