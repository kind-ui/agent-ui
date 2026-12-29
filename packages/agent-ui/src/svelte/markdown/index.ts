import type {
  MarkdownCode,
  MarkdownHeading,
  MarkdownImage,
  MarkdownInlineCode,
  MarkdownLink,
  MarkdownList,
  MarkdownTableNode,
} from "@kind-ui/agent-ui/core";
import type { Component, ComponentProps, Snippet } from "svelte";
import Markdown from "./Markdown.svelte";

export { Markdown };
export type MarkdownProps = ComponentProps<typeof Markdown>;

export type MarkdownLinkProps = MarkdownLink & { children: Snippet };
export type MarkdownImageProps = MarkdownImage;
export type MarkdownInlineCodeProps = MarkdownInlineCode;
export type MarkdownCodeProps = MarkdownCode;
export type MarkdownHeadingProps = MarkdownHeading & { children: Snippet };
export type MarkdownListProps = MarkdownList & { children: Snippet };
/** Its children are the `thead` and `tbody`, for a `MarkdownTable`. */
export type MarkdownTableNodeProps = MarkdownTableNode & { children: Snippet };

/** What renders each kind of node instead of the default. */
export type MarkdownComponents = {
  link?: Component<MarkdownLinkProps>;
  image?: Component<MarkdownImageProps>;
  inlineCode?: Component<MarkdownInlineCodeProps>;
  code?: Component<MarkdownCodeProps>;
  heading?: Component<MarkdownHeadingProps>;
  list?: Component<MarkdownListProps>;
  table?: Component<MarkdownTableNodeProps>;
};
