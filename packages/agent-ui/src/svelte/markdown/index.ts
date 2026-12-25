import type { MarkdownCode, MarkdownImage, MarkdownInlineCode, MarkdownLink } from "@kind-ui/agent-ui/core";
import type { Component, ComponentProps, Snippet } from "svelte";
import Markdown from "./Markdown.svelte";

export { Markdown };
export type MarkdownProps = ComponentProps<typeof Markdown>;

export type MarkdownLinkProps = MarkdownLink & { children: Snippet };
export type MarkdownImageProps = MarkdownImage;
export type MarkdownInlineCodeProps = MarkdownInlineCode;
export type MarkdownCodeProps = MarkdownCode;

/** What renders each kind of node instead of the default. */
export type MarkdownComponents = {
  link?: Component<MarkdownLinkProps>;
  image?: Component<MarkdownImageProps>;
  inlineCode?: Component<MarkdownInlineCodeProps>;
  code?: Component<MarkdownCodeProps>;
};
