import type { Diagram, Highlight } from "../code-block/code-block.js";
import type { MdNode } from "../markdown/index.js";

/** Each layer types its own components. */
export type MarkdownComponentMap = Partial<Record<"link" | "image" | "inlineCode" | "code", unknown>>;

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
