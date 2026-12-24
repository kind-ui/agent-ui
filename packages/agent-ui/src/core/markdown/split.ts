// Adapted from Apache-2.0 code; see THIRD_PARTY_NOTICES.md. HTML merges only from a `<details>` to its `</details>`:
// other raw HTML renders as text. An extension's block tokenizer keeps its own multi-line blocks, like a `$$` fence,
// whole.
import { Lexer, Tokenizer, type TokenizerExtension, type Tokens } from "marked";
import { detailsDepth } from "./details.js";

const footnoteDefinition = /^ {0,3}\[\^[^\]\s]+\]:/;

// marked has no footnotes and would take `[^x]: word` as a link definition, dropping its text.
// micromark (gfm) never does, so leave it to the paragraph rule.
class FootnoteTokenizer extends Tokenizer {
  override def(src: string): Tokens.Def | undefined {
    return footnoteDefinition.test(src) ? undefined : super.def(src);
  }
}

export interface Split {
  input: string;
  blocks: string[];
  verifiedCount: number;
  verifiedLength: number;
}

// Returns null when the document has link definitions, which must share one parse with their references.
// The lexer records only definitions outside code. Footnote definitions split like other blocks,
// keeping their indented continuation, which marked lexes as indented code.
function lexBlocks(markdown: string, extensions: TokenizerExtension[]): string[] | null {
  const lexer = new Lexer({
    gfm: true,
    tokenizer: new FootnoteTokenizer(),
    // marked copies the rest of the source for each paragraph while it has any extension, so none is passed without.
    extensions: extensions.length
      ? {
          renderers: {},
          childTokens: {},
          block: extensions.map((extension) => extension.tokenizer),
          startBlock: extensions.flatMap((extension) => (extension.start ? [extension.start] : [])),
        }
      : null,
  });
  const tokens = lexer.blockTokens(markdown);
  if (Object.keys(lexer.tokens.links).length > 0) return null;
  const blocks: string[] = [];
  let openDetails = 0;
  for (const token of tokens) {
    const last = blocks.length - 1;
    const continues =
      openDetails > 0 ||
      token.type === "space" ||
      (token.type === "code" &&
        token.codeBlockStyle === "indented" &&
        footnoteDefinition.test(blocks[last] ?? ""));
    if (continues && last >= 0) blocks[last] += token.raw;
    else blocks.push(token.raw);
    if (token.type === "html") openDetails = detailsDepth(token.raw, openDetails);
  }
  return blocks;
}

// Appended text can still change the last two blocks: a lone "#" ends the paragraph above it, "2." extends a list.
export function countFinalBlocks(blocks: string[]): number {
  for (let i = blocks.length - 3; i >= 0; i -= 1) {
    if (blocks[i]?.endsWith("\n\n")) return i + 1;
  }
  return 0;
}

function reuse(previous: Split, input: string, extensions: TokenizerExtension[]): Split | null {
  if (input.length <= previous.input.length || !input.startsWith(previous.input)) return null;
  const finalCount = countFinalBlocks(previous.blocks);
  if (finalCount === 0) return null;
  let { verifiedCount, verifiedLength } = previous;
  // A setext underline can pull blocks together, so the final region may have shrunk.
  if (verifiedCount > finalCount) {
    verifiedCount = 0;
    verifiedLength = 0;
  }
  // marked trims some raws (a bare "- " lexes to "-\n"), so check offsets before trusting them.
  while (verifiedCount < finalCount) {
    const block = previous.blocks[verifiedCount];
    if (block === undefined || !input.startsWith(block, verifiedLength)) return null;
    verifiedLength += block.length;
    verifiedCount += 1;
  }
  const tail = lexBlocks(input.slice(verifiedLength), extensions);
  if (!tail) return null;
  return { input, blocks: previous.blocks.slice(0, finalCount).concat(tail), verifiedCount, verifiedLength };
}

export function splitBlocks(source: string, previous?: Split, extensions: TokenizerExtension[] = []): Split {
  const input = source.replace(/\r\n?/g, "\n");
  if (previous?.input === input) return previous;
  const reused = previous ? reuse(previous, input, extensions) : null;
  if (reused) return reused;
  const blocks = lexBlocks(input, extensions) ?? (input ? [input] : []);
  return { input, blocks, verifiedCount: 0, verifiedLength: 0 };
}
