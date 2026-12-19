import { mathFromMarkdown } from "mdast-util-math";
import { math as mathSyntax } from "micromark-extension-math";
import type { Typeset } from "../markdown-math/markdown-math.js";
import type { MarkdownExtension } from "./engine.js";

const opening = /^ {0,3}(\${2,})[^$\n]*(?:\n|$)/;
const closing = /^ {0,3}(\${2,})[ \t]*(?:\n|$)/gm;

let katex: Promise<typeof import("katex")> | undefined;

// MathML needs no stylesheet or fonts, and takes the text's color in either theme.
const typeset: Typeset = async (tex, display) => {
  katex ??= import("katex");
  const { default: library } = await katex;
  return library.renderToString(tex, {
    displayMode: display,
    output: "mathml",
    throwOnError: true,
    trust: false,
    maxSize: 20,
    maxExpand: 1000,
  });
};

/** `$…$` and `$$…$$` math, typeset with KaTeX, which loads when the first formula shows. */
export function math(): MarkdownExtension {
  return {
    // A `$$` fence is one block up to its closing `$$`, blank lines and all, as a code fence is.
    block: {
      name: "math",
      level: "block",
      start: (src) => /^ {0,3}\$\$/m.exec(src)?.index,
      tokenizer: (src) => {
        const [line, dollars = ""] = opening.exec(src) ?? [];
        if (line === undefined) return undefined;
        closing.lastIndex = line.length;
        for (let close = closing.exec(src); close; close = closing.exec(src)) {
          if ((close[1]?.length ?? 0) >= dollars.length) {
            return { type: "math", raw: src.slice(0, close.index + close[0].length) };
          }
        }
        return { type: "math", raw: src };
      },
    },
    micromark: mathSyntax(),
    fromMarkdown: mathFromMarkdown(),
    typeset,
  };
}
