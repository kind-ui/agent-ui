import { announce, type ChangeDetails, createChange, css, type SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { createCopy } from "../clipboard.js";
import { definePrimitive } from "../define-primitive.js";
import {
  createFullScreen,
  DIAGRAM_ZOOM,
  FULL_SCREEN_ACTIONS,
  type FullScreenApi,
  type FullScreenState,
  fullScreenRootAttrs,
  fullScreenSlots,
  fullScreenState,
  withFullScreen,
} from "../full-screen.js";
import { type LabelOptions, type Translate, translatorFor } from "../messages.js";
import { CODE_BLOCK_MESSAGES, type CodeBlockMessages } from "./messages.js";

/**
 * A run of highlighted code. Its `content` may hold line breaks. `color` is any CSS color: a
 * `light-dark()` pair follows `color-scheme` like the theme tokens do.
 */
export type Token = { content: string; color?: string; fontStyle?: "italic" | "bold" };

/** Resolves the tokens of `code`, whose contents joined are `code`. `highlight` from `@kind-ui/agent-ui/highlight/shiki` is one. */
export type Highlight = (code: string, language: string | undefined) => Promise<Token[]>;

/** The colors and font a diagram is drawn in: the code block's own, as computed CSS values. */
export type DiagramTheme = {
  text: string;
  muted: string;
  /** The block's background and each one behind it, nearest first, so a translucent one can be blended. */
  backgrounds: string[];
  border: string;
  accent: string;
  font: string;
};

/** Draws `code` as SVG markup, rejecting code it can't read. `mermaid()` from `@kind-ui/agent-ui/markdown/mermaid` has one. */
export type Diagram = (code: string, theme: DiagramTheme) => Promise<string>;

export type CodeBlockWrapChangeReason = "wrap-press" | "imperative";

export type CodeBlockShowCodeChangeReason = "view-press" | "imperative";

export type CodeBlockOptions = LabelOptions<CodeBlockMessages> & {
  /**
   * The code to show.
   * @default ""
   */
  code?: string;
  /** The code's language, like `"ts"`, shown in the header and passed to `highlight`. */
  language?: string;
  /**
   * Resolves colored tokens for the code; plain text shows until it does. While code streams in, the highlighted
   * start shows with the rest plain. A new function each render is fine, and a rejection isn't retried until `code`
   * or `language` changes.
   */
  highlight?: Highlight;
  /** Whether long lines wrap. Passing it controls it: change it in `onWrapChange`. Don't pass it with `defaultWrap`. */
  wrap?: boolean;
  /**
   * Whether long lines wrap at first, when `wrap` isn't passed.
   * @default false
   */
  defaultWrap?: boolean;
  /** Called before wrapping turns on or off; cancel `details` to keep it as it is. */
  onWrapChange?: (wrap: boolean, details: ChangeDetails<CodeBlockWrapChangeReason>) => void;
  /**
   * Numbers each line.
   * @default false
   */
  lineNumbers?: boolean;
  /**
   * Whether the code is still arriving, so the view follows its end.
   * @default false
   */
  streaming?: boolean;
  /** Draws the code as a diagram, with a button to show the code instead. The code shows while it draws or if it fails. */
  diagram?: Diagram;
  /**
   * Whether the code shows in place of the drawn `diagram`. Passing it controls it: change it in `onShowCodeChange`.
   * Don't pass it with `defaultShowCode`.
   */
  showCode?: boolean;
  /**
   * Whether the code shows in place of the drawn `diagram` at first, when `showCode` isn't passed.
   * @default false
   */
  defaultShowCode?: boolean;
  /** Called before the code or the diagram shows; cancel `details` to keep it as it is. */
  onShowCodeChange?: (showCode: boolean, details: ChangeDetails<CodeBlockShowCodeChangeReason>) => void;
  /**
   * Whether the code scrolls inside a block of at most `--kind-code-block-max-height` (28rem). With `false`, the block
   * is as tall as its code and its header sticks to the top of the page's scroller as you read past it.
   * @default true
   */
  bounded?: boolean;
};

export type CodeBlockState = FullScreenState & {
  code: string;
  language: string | undefined;
  wrap: boolean;
  lineNumbers: boolean;
  streaming: boolean;
  /** The code split into lines of tokens: highlighted where a result covers it, plain after. */
  lines: Token[][];
  copied: boolean;
  /** Where the `diagram` drawing is. */
  diagram: "none" | "drawing" | "drawn" | "failed";
  /** Whether the code shows in place of the drawn diagram. */
  showCode: boolean;
  /** The `bounded` option. */
  bounded: boolean;
  /** Reads the block's words, from `labels`, `messages` and the English defaults. */
  t: Translate<CodeBlockMessages>;
};

export type CodeBlockApi = {
  /** Copies the code, and resolves with whether the clipboard write went through. */
  copy: () => Promise<boolean>;
  isWrapped: () => boolean;
  /** Returns whether the change was accepted. */
  setWrap: (wrap: boolean, event?: Event) => boolean;
  /** Turns line wrapping on or off, and returns whether the change was accepted. */
  toggleWrap: (event?: Event) => boolean;
  /** Whether the code shows in place of the drawn diagram. */
  isShowingCode: () => boolean;
  /** Shows the code, or the diagram, and returns whether the change was accepted. */
  setShowCode: (showCode: boolean, event?: Event) => boolean;
  bindDiagram: (el: HTMLElement) => () => void;
  /** Draws the diagram again if the block's colors changed, as when the theme switches. */
  redrawDiagram: () => void;
  /** Draws a diagram that failed again. Offered only while it has failed. */
  readonly retryDiagram: (() => boolean) | undefined;
} & FullScreenApi;

type CodeBlockSlot<
  Public extends object = Record<never, never>,
  Props extends BaseSlotProps = BaseSlotProps,
> = SlotDefinition<CodeBlockState, CodeBlockApi, Props, Public>;

type CopyProps = BaseSlotProps & { nativeButton?: boolean };

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type CodeBlockPrimitive = ReturnType<
  typeof definePrimitive<
    CodeBlockOptions,
    CodeBlockState,
    CodeBlockApi,
    {
      root: CodeBlockSlot;
      surface: CodeBlockSlot;
      header: CodeBlockSlot;
      actions: CodeBlockSlot;
      language: CodeBlockSlot<{ language: string | undefined }>;
      view: CodeBlockSlot;
      wrap: CodeBlockSlot;
      copy: CodeBlockSlot<Record<never, never>, CopyProps>;
      code: CodeBlockSlot<{ lines: Token[][] }>;
      diagram: CodeBlockSlot;
      retry: CodeBlockSlot<{ label: string }>;
      "full-screen": CodeBlockSlot;
      "zoom-out": CodeBlockSlot;
      "zoom-reset": CodeBlockSlot;
      "zoom-in": CodeBlockSlot;
    }
  >
>;

type Highlighted = { code: string; tokens: Token[] };

function toLines(code: string, highlighted: Highlighted | undefined): Token[][] {
  const tokens = highlighted
    ? [...highlighted.tokens, { content: code.slice(highlighted.code.length) }]
    : [{ content: code }];
  const lines: Token[][] = [[]];
  for (const token of tokens) {
    token.content.split("\n").forEach((content, index) => {
      if (index > 0) lines.push([]);
      if (content) lines[lines.length - 1]?.push({ ...token, content });
    });
  }
  if (lines.length > 1 && lines[lines.length - 1]?.length === 0) lines.pop();
  return lines;
}

function backgrounds(el: Element): string[] {
  const colors: string[] = [];
  for (let at: Element | null = el; at; at = at.parentElement) {
    const color = getComputedStyle(at).backgroundColor;
    if (color !== "rgba(0, 0, 0, 0)" && color !== "transparent") colors.push(color);
  }
  return colors;
}

const showsDiagram = (state: CodeBlockState) => state.diagram === "drawn" && !state.showCode;

const presentation = (options: CodeBlockOptions) => ({
  code: options.code ?? "",
  language: options.language,
  lineNumbers: options.lineNumbers ?? false,
  streaming: options.streaming ?? false,
  bounded: options.bounded ?? true,
  t: translatorFor(CODE_BLOCK_MESSAGES, options),
});

export const codeBlockPrimitive: CodeBlockPrimitive = definePrimitive({
  name: "kind-code-block",
  options: {
    code: "string",
    language: "string",
    highlight: "value",
    wrap: "boolean",
    defaultWrap: "boolean",
    onWrapChange: "callback",
    lineNumbers: "boolean",
    streaming: "boolean",
    diagram: "value",
    showCode: "boolean",
    defaultShowCode: "boolean",
    onShowCodeChange: "callback",
    bounded: "boolean",
    messages: "value",
    labels: "value",
  },
  state: (options: CodeBlockOptions): CodeBlockState => ({
    ...presentation(options),
    wrap: options.wrap ?? options.defaultWrap ?? false,
    lines: toLines(options.code ?? "", undefined),
    copied: false,
    diagram: options.diagram ? "drawing" : "none",
    showCode: options.showCode ?? options.defaultShowCode ?? false,
    ...fullScreenState(),
  }),
  sync: (options: CodeBlockOptions) => ({
    ...presentation(options),
    ...(options.wrap === undefined ? {} : { wrap: options.wrap }),
    ...(options.showCode === undefined ? {} : { showCode: options.showCode }),
  }),
  controlled: ["wrap", "showCode"],
  api: (context): CodeBlockApi => {
    const { store } = context;
    const change = createChange(context);
    const copy = createCopy(context, "copied", (word) => store.get().t(word));
    let highlighted: Highlighted | undefined;
    let pending = false;
    let destroyed = false;
    context.onDestroy(() => {
      destroyed = true;
    });

    // One request at a time; once it settles, the newest code is asked for. A code and language that
    // failed aren't asked for again.
    let failed: string | undefined;
    const request = () => {
      const { code = "", language, highlight } = context.options();
      if (!highlight || pending || highlighted?.code === code || failed === code) return;
      pending = true;
      const settle = (tokens?: Token[]) => {
        if (destroyed) return;
        pending = false;
        const current = context.options();
        const currentCode = current.code ?? "";
        if (!tokens) failed = code;
        else if (current.language === language && currentCode.startsWith(code)) {
          highlighted = { code, tokens };
          store.set({ lines: toLines(currentCode, highlighted) });
        }
        request();
      };
      highlight(code, language).then(settle, () => settle());
    };

    let previous = context.options();
    context.onOptions((options) => {
      const code = options.code ?? "";
      const languageChanged = options.language !== previous.language;
      const codeChanged = code !== (previous.code ?? "");
      const highlightAdded = !previous.highlight && options.highlight !== undefined;
      const diagramChanged = options.diagram !== previous.diagram;
      previous = options;
      if (!options.diagram !== (store.get().diagram === "none")) {
        store.set({ diagram: options.diagram ? "drawing" : "none" });
      } else if (diagramChanged) redrawDiagram();
      if (highlightAdded) request();
      if (!languageChanged && !codeChanged) return;
      if (languageChanged || !code.startsWith(highlighted?.code ?? "")) highlighted = undefined;
      if (languageChanged) failed = undefined;
      store.set({ lines: toLines(code, highlighted) });
      request();
    });
    request();

    const setWrap = (wrap: boolean, event?: Event) =>
      change("wrap", wrap, event ? { reason: "wrap-press", event } : { reason: "imperative" });
    const setShowCode = (showCode: boolean, event?: Event) =>
      change("showCode", showCode, event ? { reason: "view-press", event } : { reason: "imperative" });

    // Draws again when the code or `diagram` changes, or when the block's colors do, as a theme switches.
    let redrawDiagram = () => {};
    let retryDiagram = () => {};
    const bindDiagram = (el: HTMLElement) => {
      let drawn: { code: string; diagram: Diagram | undefined; text: string } | undefined;
      const draw = () => {
        const { code = "", diagram } = context.options();
        if (!diagram) {
          drawn = undefined;
          return;
        }
        const style = getComputedStyle(el);
        if (drawn?.code === code && drawn.diagram === diagram && drawn.text === style.color) return;
        const changed = drawn?.code !== code || drawn.diagram !== diagram;
        const current = { code, diagram, text: style.color };
        drawn = current;
        if (changed) store.set({ diagram: "drawing" });
        const theme: DiagramTheme = {
          text: style.color,
          muted: style.textDecorationColor,
          backgrounds: backgrounds(context.element("root") ?? el),
          border: style.borderTopColor,
          accent: style.outlineColor,
          font: style.fontFamily,
        };
        Promise.resolve()
          .then(() => diagram(code, theme))
          .then(
            (svg) => {
              if (drawn !== current) return;
              el.innerHTML = svg;
              store.set({ diagram: "drawn" });
            },
            () => {
              if (drawn !== current) return;
              store.set({ diagram: "failed" });
              announce(store.get().t("diagramFailedAnnouncement"), { doc: el.ownerDocument });
            },
          );
      };
      draw();
      redrawDiagram = draw;
      retryDiagram = () => {
        drawn = undefined;
        store.set({ diagram: "drawing" });
        draw();
      };
      const unsubscribe = store.subscribe(draw);
      return () => {
        unsubscribe();
        drawn = undefined;
        redrawDiagram = retryDiagram = () => {};
      };
    };

    const retry = () => {
      if (store.get().diagram !== "failed") return false;
      retryDiagram();
      return true;
    };
    return withFullScreen(
      {
        bindDiagram,
        redrawDiagram: () => redrawDiagram(),
        get retryDiagram() {
          return store.get().diagram === "failed" ? retry : undefined;
        },
        copy: () => copy(store.get().code),
        isWrapped: () => store.get().wrap,
        setWrap,
        toggleWrap: (event?: Event) => setWrap(!store.get().wrap, event),
        isShowingCode: () => store.get().showCode,
        setShowCode,
      },
      createFullScreen(store, DIAGRAM_ZOOM),
      store,
      showsDiagram,
    ) as CodeBlockApi;
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
      attrs: (state) => ({
        "data-kind-code": "",
        // Code reads left to right, whatever direction the text around it has.
        dir: "ltr",
        "data-wrap": state.wrap ? "" : undefined,
        "data-streaming": state.streaming ? "" : undefined,
        "data-view": showsDiagram(state) ? "diagram" : undefined,
        "data-unbounded": state.bounded ? undefined : "",
        ...fullScreenRootAttrs(state),
      }),
    }),
    // A diagram can be shown full screen, the code too once it's there.
    ...fullScreenSlots<CodeBlockState, CodeBlockApi>(
      slot,
      () => ({}),
      DIAGRAM_ZOOM,
      (state) => showsDiagram(state) || state.expanded,
    ),
    header: slot({}),
    // Your own buttons in the header, before the block's.
    actions: slot({}),
    language: slot<BaseSlotProps, { language: string | undefined }>({
      state: (state) => ({ language: state.language }),
      attrs: (state) => ({ "data-note": state.diagram === "failed" ? state.t("diagramFailed") : undefined }),
    }),
    view: slot({
      role: "button",
      focus: "native",
      present: (state) => state.diagram === "drawn",
      press: ({ api, store }, event) => api.setShowCode(!store.get().showCode, event),
      attrs: (state) => ({
        type: "button",
        "data-kind-icon-button": "",
        "data-kind-size": "sm",
        "aria-label": state.t("showCode"),
        "aria-pressed": String(state.showCode),
      }),
    }),
    wrap: slot({
      role: "button",
      present: (state) => !showsDiagram(state),
      focus: "native",
      press: ({ api }, event) => api.toggleWrap(event),
      attrs: (state) => ({
        type: "button",
        "data-kind-icon-button": "",
        "data-kind-size": "sm",
        "aria-label": state.t("wrapLines"),
        "aria-pressed": String(state.wrap),
      }),
    }),
    copy: slot<CopyProps>({
      props: { nativeButton: "boolean" },
      role: (_state, { props }) => (props.nativeButton ? undefined : "button"),
      roles: ["button"],
      focus: "native",
      press: ({ api }) => void api.copy(),
      attrs: (state) => ({
        type: "button",
        "data-kind-icon-button": "",
        "data-kind-size": "sm",
        "aria-label": state.t("copyCode"),
        "data-copied": state.copied ? "" : undefined,
      }),
    }),
    code: slot<BaseSlotProps, { lines: Token[][] }>({
      state: (state) => ({ lines: state.lines }),
      attrs: (state) => ({
        "data-wrap": state.wrap ? "" : undefined,
        "data-line-numbers": state.lineNumbers ? "" : undefined,
        style: css({ "--kind-code-block-digits": String(String(state.lines.length).length) }),
      }),
    }),
    diagram: slot({
      role: "img",
      present: (state) => state.diagram !== "none",
      attrs: (state) => ({ "aria-label": state.t("diagram"), hidden: showsDiagram(state) ? undefined : "" }),
      // `code-block.css` transitions its `color`, so a theme switch ends a transition here.
      on: { transitionend: (_event, { api }) => api.redrawDiagram() },
      bind: (el, { api }) => api.bindDiagram(el),
    }),
    retry: slot<BaseSlotProps, { label: string }>({
      role: "button",
      focus: "native",
      present: (state) => state.diagram === "failed",
      press: ({ api }) => void api.retryDiagram?.(),
      state: (state) => ({ label: state.t("retry") }),
      attrs: () => ({ type: "button", "data-kind-button": "", "data-kind-size": "sm" }),
    }),
  }),
  agent: { actions: ["copy", "toggleWrap", "retryDiagram", ...FULL_SCREEN_ACTIONS] },
});
