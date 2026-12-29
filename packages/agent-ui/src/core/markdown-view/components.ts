import { toString as plainText } from "mdast-util-to-string";
import type { Diagram, Highlight } from "../code-block/code-block.js";
import type { MdNode } from "../markdown/index.js";

/** Each layer types its own components. */
export type MarkdownComponentMap = Partial<
  Record<"link" | "image" | "inlineCode" | "code" | "heading" | "list" | "table", unknown>
>;

/** What a `heading` component gets, beside its children. */
export type MarkdownHeading = {
  /** The number of `#`s, which a component usually turns into its heading level. */
  depth: 1 | 2 | 3 | 4 | 5 | 6;
  /** The heading's plain text, for an anchor's id. */
  text: string;
};

/** What a `list` component gets, beside its items as children. */
export type MarkdownList = {
  ordered: boolean;
  /** An ordered list's first number, when it isn't 1. */
  start?: number;
};

/**
 * What a `table` component gets, beside its rows as children: what to pass Markdown Table, so a component can wrap one
 * with its own `formats` or put something beside it.
 */
export type MarkdownTableNode = {
  /** The table's Markdown, for Markdown Table's `markdown`. */
  markdown: string;
  /** How many columns it has, for `--kind-markdown-table-columns`. */
  columns: number;
  /** Its accessible name, for Markdown Table's `aria-label`. */
  label: string;
};

/** What a `link` component gets, beside its children. */
export type MarkdownLink = {
  /** The URL, left out unless it's an absolute `http:`, `https:` or `mailto:` target. */
  href?: string;
  /** The target as written, unchecked, like `src/auth.ts:42`. Match it to what you know; never use it as an `href`. */
  source: string;
  title?: string;
  /** The link's plain text. */
  text: string;
};

/** What an `image` component gets. */
export type MarkdownImage = {
  /** The URL, left out unless it's relative or `http:`, `https:` or `mailto:`. */
  src?: string;
  /** The URL as written, unchecked. */
  source: string;
  alt: string;
  title?: string;
  /** Whether it sits inside a link or a details summary, where a link or a button can't. */
  linked: boolean;
};

/** What an `inlineCode` component gets. */
export type MarkdownInlineCode = {
  code: string;
  /** Whether it sits inside a link or a details summary, where a link or a button can't. */
  linked: boolean;
};

/** What a `code` component gets: Code Block's options, and the fence's words after its language as `meta`. */
export type MarkdownCode = {
  code: string;
  language?: string;
  meta?: string;
  highlight?: Highlight;
  streaming: boolean;
  /** Draws the code as a diagram, once its fence closes, from the extensions. */
  diagram?: Diagram;
};

type Node<Type extends MdNode["type"]> = Extract<MdNode, { type: Type }>;

export const markdownLink = ({ url, source, title, text }: Node<"link">): MarkdownLink => ({
  ...(url === null ? {} : { href: url }),
  source,
  ...(title === undefined ? {} : { title }),
  text,
});

export const markdownImage = ({ url, source, title, alt, linked }: Node<"image">): MarkdownImage => ({
  ...(url === null ? {} : { src: url }),
  source,
  alt,
  ...(title === undefined ? {} : { title }),
  linked: linked ?? false,
});

export const markdownHeading = (node: Node<"heading">): MarkdownHeading => ({
  depth: node.depth,
  text: plainText(node),
});

export const markdownList = ({ ordered, start }: Node<"list">): MarkdownList => ({
  ordered,
  ...(ordered && start !== undefined && start !== 1 ? { start } : {}),
});

export const markdownTable = ({ markdown, align }: Node<"table">, label: string): MarkdownTableNode => ({
  markdown,
  columns: align.length,
  label,
});

export const markdownInlineCode = ({ value, linked }: Node<"inlineCode">): MarkdownInlineCode => ({
  code: value,
  linked: linked ?? false,
});

export const markdownCode = (
  { value, lang, meta, open }: Node<"code">,
  {
    highlight,
    streaming,
    diagrams,
  }: { highlight: Highlight | undefined; streaming: boolean; diagrams: Record<string, Diagram> },
): MarkdownCode => {
  const diagram = open || !lang ? undefined : diagrams[lang];
  return {
    code: value,
    ...(lang ? { language: lang } : {}),
    ...(meta ? { meta } : {}),
    ...(highlight ? { highlight } : {}),
    streaming,
    ...(diagram ? { diagram } : {}),
  };
};
