import { type MarkdownTableFormatRow, markdownTablePrimitive } from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { MenuTrigger } from "@ui-sdk/solid/menu";
import { createParts } from "@ui-sdk/solid/primitive";
import { For, omit } from "solid-js";
import {
  KindMenu,
  KindMenuContent,
  KindMenuItem,
  KindMenuItemContent,
  menuProps,
  menuTriggerProps,
} from "./internal/menu.js";
import { withMessages } from "./internal/messages.js";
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
const Root = withMessages(parts.Root);

export type MarkdownTableProps = Omit<ComponentProps<typeof parts.Root>, "children"> & {
  /** The table's `thead` and `tbody`. */
  children?: JSX.Element;
};

// Hidden from agents, which use the table's own `copy`.
function Formats() {
  return (
    <parts.Formats>
      {(menu) => (
        <KindMenu {...menuProps(menu)}>
          <parts.FormatsTrigger>
            {(trigger) => (
              <MenuTrigger {...menuTriggerProps(trigger)} data-kind-size="sm" data-agent-hidden="">
                <span data-menu-trigger-icon="" aria-hidden="true" />
              </MenuTrigger>
            )}
          </parts.FormatsTrigger>
          <parts.FormatsContent>
            {(state: { rows: MarkdownTableFormatRow[] }) => (
              <KindMenuContent align="end" sideOffset={6} data-agent-hidden="">
                <For each={state.rows}>
                  {({ value, label }) => (
                    <KindMenuItem value={value} label={label}>
                      <KindMenuItemContent label={label} />
                    </KindMenuItem>
                  )}
                </For>
              </KindMenuContent>
            )}
          </parts.FormatsContent>
        </KindMenu>
      )}
    </parts.Formats>
  );
}

/**
 * A table with a copy button, and a menu that copies it as Markdown, CSV or HTML. Name it with `aria-label`. Set
 * `--kind-markdown-table-columns` to the column count so it scrolls sideways rather than squeezing its columns.
 */
export function MarkdownTable(props: MarkdownTableProps) {
  return (
    <Root {...omit(props, "children")}>
      <parts.Header>
        <parts.Copy />
        <Formats />
      </parts.Header>
      <KindScrollArea>
        <KindScrollAreaViewport>
          <KindScrollAreaContent>
            <parts.Table>{props.children}</parts.Table>
          </KindScrollAreaContent>
        </KindScrollAreaViewport>
        <KindScrollAreaScrollbar orientation="horizontal">
          <KindScrollAreaThumb />
        </KindScrollAreaScrollbar>
      </KindScrollArea>
    </Root>
  );
}
