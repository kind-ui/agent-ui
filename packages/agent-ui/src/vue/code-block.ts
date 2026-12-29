import { codeBlockPrimitive, type Token } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, h } from "vue";
import { useMessages, withProvided } from "./internal/messages.js";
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

const tokenStyle = (token: Token) => (token.color ? { "--kind-code-block-token": token.color } : undefined);

const code = () =>
  h(parts.Code, null, {
    default: ({ state }: { state: { lines: Token[][] } }) =>
      h(
        "code",
        state.lines.map((line, index) =>
          h(
            "span",
            { key: index, "data-line": "" },
            line.map((token, at) =>
              h(
                "span",
                { key: at, "data-font-style": token.fontStyle, style: tokenStyle(token) },
                token.content,
              ),
            ),
          ),
        ),
      ),
  });

const scrollContent = () => [
  h(KindScrollAreaViewport, null, () => h(KindScrollAreaContent, null, code)),
  h(KindScrollAreaScrollbar, { orientation: "horizontal" }, () => h(KindScrollAreaThumb)),
  h(KindScrollAreaScrollbar, { orientation: "vertical" }, () => h(KindScrollAreaThumb)),
];

export const toolCodeBlock = defineComponent({
  name: "ToolCodeBlock",
  inheritAttrs: false,
  props: {
    streaming: { type: Boolean, default: undefined },
  },
  setup(props, { attrs }) {
    const messages = useMessages();
    return () =>
      h(parts.Root, withProvided({ ...attrs, streaming: props.streaming }, messages), () =>
        h(KindScrollArea, { stickToEnd: props.streaming ?? false }, scrollContent),
      );
  },
});

/**
 * A code block with its language, a wrap toggle and a copy button, or a `diagram` of it, which shows full screen with
 * zoom and offers Retry when it fails to draw. Name it with `aria-label`.
 */
export const CodeBlock = defineComponent({
  name: "CodeBlock",
  inheritAttrs: false,
  props: {
    /** Shows the language, the wrap toggle and the copy button. */
    header: { type: Boolean, default: true },
    streaming: { type: Boolean, default: undefined },
  },
  setup(props, { attrs, slots }) {
    const messages = useMessages();
    const body = () => [
      props.header &&
        h(parts.Header, null, () => [
          h(parts.Language, null, {
            default: ({ state }: { state: { language: string | undefined } }) => state.language,
          }),
          // Your own buttons in the `actions` slot, before the wrap toggle and the copy button.
          slots.actions && h(parts.Actions, null, () => slots.actions?.()),
          h(parts.Retry, null, { default: ({ state }: { state: { label: string } }) => state.label }),
          h(parts.ZoomOut),
          h(parts.ZoomReset),
          h(parts.ZoomIn),
          h(parts.View),
          h(parts.Wrap),
          h(parts.Copy, { nativeButton: true }),
          h(parts.FullScreen),
        ]),
      h(KindScrollArea, { stickToEnd: props.streaming ?? false }, scrollContent),
    ];
    return () =>
      h(parts.Root, withProvided({ ...attrs, streaming: props.streaming }, messages), {
        ...slots,
        default: () => h(parts.Surface, null, () => [...body(), attrs.diagram && h(parts.Diagram)]),
      });
  },
});
