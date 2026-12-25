import type { Highlight } from "./code-block.js";

/**
 * A `highlight` for Code Block, over shiki (install `shiki`). shiki loads at the first call and each grammar at the
 * first use of its language; an unknown language stays plain. Colors are the `--kind-syntax-*` tokens.
 */
export const highlight: Highlight = async (code, language) => {
  const { tokenize } = await import("./shiki-engine.js");
  return tokenize(code, language);
};
