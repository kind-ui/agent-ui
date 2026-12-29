"use client";

import { codeBlockPrimitive, type Token } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { useMessages } from "./internal/messages.js";
import {
  KindScrollArea,
  KindScrollAreaContent,
  KindScrollAreaScrollbar,
  KindScrollAreaThumb,
  KindScrollAreaViewport,
} from "./internal/scroll-area.js";

const parts = createParts(codeBlockPrimitive, {
  root: "div",
  surface: "div",
  header: "div",
  actions: "span",
  language: "span",
  view: "button",
  wrap: "button",
  copy: "button",
  code: "pre",
  diagram: "div",
  retry: "button",
  "full-screen": "button",
  "zoom-out": "button",
  "zoom-reset": "button",
  "zoom-in": "button",
});

const tokenStyle = (token: Token) =>
  token.color ? ({ "--kind-code-block-token": token.color } as CSSProperties) : undefined;

export type CodeBlockProps = Omit<ComponentProps<typeof parts.Root>, "children"> & {
  /**
   * Shows the language, the wrap toggle and the copy button.
   * @default true
   */
  header?: boolean;
  /** Your own buttons in the header, before the wrap toggle and the copy button. */
  actions?: ReactNode;
};

/**
 * A code block with its language, a wrap toggle and a copy button, or a `diagram` of it, which shows full screen with
 * zoom and offers Retry when it fails to draw. Name it with `aria-label`.
 */
export function CodeBlock({ header = true, actions, ...props }: CodeBlockProps) {
  const messages = useMessages();
  return (
    <parts.Root {...props} messages={props.messages ?? messages}>
      <parts.Surface>
        {header && (
          <parts.Header>
            <parts.Language>{({ language }) => language}</parts.Language>
            {actions !== undefined && <parts.Actions>{actions}</parts.Actions>}
            <parts.Retry>{({ label }) => label}</parts.Retry>
            <parts.ZoomOut />
            <parts.ZoomReset />
            <parts.ZoomIn />
            <parts.View />
            <parts.Wrap />
            <parts.Copy nativeButton />
            <parts.FullScreen />
          </parts.Header>
        )}
        <KindScrollArea stickToEnd={props.streaming ?? false}>{SCROLL_CONTENT}</KindScrollArea>
        {props.diagram && <parts.Diagram />}
      </parts.Surface>
    </parts.Root>
  );
}

export function toolCodeBlock(props: Omit<CodeBlockProps, "header" | "actions" | "diagram">) {
  const messages = useMessages();
  return (
    <parts.Root {...props} messages={props.messages ?? messages}>
      <KindScrollArea stickToEnd={props.streaming ?? false}>{SCROLL_CONTENT}</KindScrollArea>
    </parts.Root>
  );
}

// Shared, so a streamed chunk renders only the parts whose state changed.
const SCROLL_CONTENT = (
  <>
    <KindScrollAreaViewport>
      <KindScrollAreaContent>
        <parts.Code>
          {({ lines }) => (
            <code>
              {lines.map((line, index) => (
                <span key={index} data-line="">
                  {line.map((token, at) => (
                    <span key={at} data-font-style={token.fontStyle} style={tokenStyle(token)}>
                      {token.content}
                    </span>
                  ))}
                </span>
              ))}
            </code>
          )}
        </parts.Code>
      </KindScrollAreaContent>
    </KindScrollAreaViewport>
    <KindScrollAreaScrollbar orientation="horizontal">
      <KindScrollAreaThumb />
    </KindScrollAreaScrollbar>
    <KindScrollAreaScrollbar orientation="vertical">
      <KindScrollAreaThumb />
    </KindScrollAreaScrollbar>
  </>
);
