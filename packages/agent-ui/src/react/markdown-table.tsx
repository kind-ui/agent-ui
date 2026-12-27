"use client";

import { markdownTablePrimitive } from "@kind-ui/agent-ui/core";
import { MenuTrigger } from "@ui-sdk/react/menu";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps, ReactNode } from "react";
import { KindMenu, KindMenuContent, KindMenuItem, KindMenuItemContent } from "./internal/menu.js";
import { useMessages } from "./internal/messages.js";
import {
  KindScrollArea,
  KindScrollAreaContent,
  KindScrollAreaScrollbar,
  KindScrollAreaThumb,
  KindScrollAreaViewport,
} from "./internal/scroll-area.js";

const parts = createParts(markdownTablePrimitive, {
  root: "div",
  header: "div",
  copy: "button",
  formats: "span",
  "formats-trigger": "span",
  "formats-content": "span",
  table: "table",
});

export type MarkdownTableProps = Omit<ComponentProps<typeof parts.Root>, "children"> & {
  /** The table's `thead` and `tbody`. */
  children?: ReactNode;
};

// Hidden from agents, which use the table's own `copy`.
const FORMATS = (
  <parts.Formats>
    {(menu) => (
      <KindMenu {...menu}>
        <parts.FormatsTrigger>
          {(trigger) => (
            <MenuTrigger {...trigger} data-kind-size="sm" data-agent-hidden="">
              <span data-menu-trigger-icon="" aria-hidden="true" />
            </MenuTrigger>
          )}
        </parts.FormatsTrigger>
        <parts.FormatsContent>
          {({ rows }) => (
            <KindMenuContent align="end" sideOffset={6} data-agent-hidden="">
              {rows.map(({ value, label }) => (
                <KindMenuItem key={value} value={value} label={label}>
                  <KindMenuItemContent label={label} />
                </KindMenuItem>
              ))}
            </KindMenuContent>
          )}
        </parts.FormatsContent>
      </KindMenu>
    )}
  </parts.Formats>
);

/**
 * A table with a copy button, and a menu that copies it as Markdown, CSV or HTML. Name it with `aria-label`. Set
 * `--kind-markdown-table-columns` to the column count so it scrolls sideways rather than squeezing its columns.
 */
export function MarkdownTable({ children, ...props }: MarkdownTableProps) {
  const messages = useMessages();
  return (
    <parts.Root {...props} messages={props.messages ?? messages}>
      <parts.Header>
        <parts.Copy />
        {FORMATS}
      </parts.Header>
      <KindScrollArea>
        <KindScrollAreaViewport>
          <KindScrollAreaContent>
            <parts.Table>{children}</parts.Table>
          </KindScrollAreaContent>
        </KindScrollAreaViewport>
        <KindScrollAreaScrollbar orientation="horizontal">
          <KindScrollAreaThumb />
        </KindScrollAreaScrollbar>
      </KindScrollArea>
    </parts.Root>
  );
}
