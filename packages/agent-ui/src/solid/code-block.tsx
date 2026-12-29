import { codeBlockPrimitive, type Token } from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { For, omit, Show } from "solid-js";
import { withMessages } from "./internal/messages.js";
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
const Root = withMessages(parts.Root);

const tokenStyle = (token: Token): JSX.CSSProperties | undefined =>
  token.color ? { "--kind-code-block-token": token.color } : undefined;

export type CodeBlockProps = Omit<ComponentProps<typeof parts.Root>, "children"> & {
  /**
   * Shows the language, the wrap toggle and the copy button.
   * @default true
   */
  header?: boolean;
  /** Your own buttons in the header, before the wrap toggle and the copy button. */
  actions?: JSX.Element;
};

/**
 * A code block with its language, a wrap toggle and a copy button, or a `diagram` of it, which shows full screen with
 * zoom and offers Retry when it fails to draw. Name it with `aria-label`.
 */
export function CodeBlock(props: CodeBlockProps) {
  return (
    <Root {...omit(props, "header", "actions")}>
      <parts.Surface>
        <Show when={props.header !== false}>
          <parts.Header>
            <parts.Language>{(state) => state.language}</parts.Language>
            <Show when={props.actions !== undefined}>
              <parts.Actions>{props.actions}</parts.Actions>
            </Show>
            <parts.Retry>{(state: { label: string }) => state.label}</parts.Retry>
            <parts.ZoomOut />
            <parts.ZoomReset />
            <parts.ZoomIn />
            <parts.View />
            <parts.Wrap />
            <parts.Copy nativeButton />
            <parts.FullScreen />
          </parts.Header>
        </Show>
        <CodeBlockContent streaming={props.streaming} />
        <Show when={props.diagram}>
          <parts.Diagram />
        </Show>
      </parts.Surface>
    </Root>
  );
}

export function toolCodeBlock(props: Omit<CodeBlockProps, "header" | "actions" | "diagram">) {
  return (
    <Root {...props}>
      <CodeBlockContent streaming={props.streaming} />
    </Root>
  );
}

function CodeBlockContent(props: { streaming?: boolean }) {
  return (
    <KindScrollArea stickToEnd={props.streaming ?? false}>
      <KindScrollAreaViewport>
        <KindScrollAreaContent>
          <parts.Code>
            {(state) => (
              <code>
                {/* Keyed by place, so a streamed chunk updates the last line in place. */}
                <For each={state.lines} keyed={false}>
                  {(line) => (
                    <span data-line="">
                      <For each={line()} keyed={false}>
                        {(token) => (
                          <span data-font-style={token().fontStyle} style={tokenStyle(token())}>
                            {token().content}
                          </span>
                        )}
                      </For>
                    </span>
                  )}
                </For>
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
    </KindScrollArea>
  );
}
