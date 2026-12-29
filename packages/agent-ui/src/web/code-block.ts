import {
  type CodeBlockApi,
  type CodeBlockOptions,
  type CodeBlockShowCodeChangeReason,
  type CodeBlockState,
  type CodeBlockWrapChangeReason,
  codeBlockPrimitive,
  elementMessages,
  type Token,
} from "@kind-ui/agent-ui/core";
import { createParts, wrappedButton, wrappedChild } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";
import { defineInternalScrollArea } from "./internal/scroll-area.js";

const scrollAreaParts = `
  <kind-internal-scroll-area>
    <ui-scroll-area>
      <ui-scroll-area-viewport>
        <ui-scroll-area-content><kind-code-block-code><pre><code></code></pre></kind-code-block-code></ui-scroll-area-content>
      </ui-scroll-area-viewport>
      <ui-scroll-area-scrollbar orientation="horizontal"><ui-scroll-area-thumb></ui-scroll-area-thumb></ui-scroll-area-scrollbar>
      <ui-scroll-area-scrollbar orientation="vertical"><ui-scroll-area-thumb></ui-scroll-area-thumb></ui-scroll-area-scrollbar>
    </ui-scroll-area>
  </kind-internal-scroll-area>
  <kind-code-block-diagram></kind-code-block-diagram>`;

const parts = `
  <kind-code-block-surface>
    <kind-code-block-header>
      <kind-code-block-language></kind-code-block-language>
      <kind-code-block-actions></kind-code-block-actions>
      <kind-code-block-retry><button></button></kind-code-block-retry>
      <kind-code-block-zoom-out><button></button></kind-code-block-zoom-out>
      <kind-code-block-zoom-reset><button></button></kind-code-block-zoom-reset>
      <kind-code-block-zoom-in><button></button></kind-code-block-zoom-in>
      <kind-code-block-view><button></button></kind-code-block-view>
      <kind-code-block-wrap><button></button></kind-code-block-wrap>
      <kind-code-block-copy native-button><button></button></kind-code-block-copy>
      <kind-code-block-full-screen><button></button></kind-code-block-full-screen>
    </kind-code-block-header>${scrollAreaParts}
  </kind-code-block-surface>`;

const sameTokens = (a: Token[] | undefined, b: Token[]) =>
  a?.length === b.length &&
  a.every((token, i) => {
    const other = b[i] as Token;
    return (
      token.content === other.content && token.color === other.color && token.fontStyle === other.fontStyle
    );
  });

function tokenElement(token: Token): HTMLElement {
  const span = document.createElement("span");
  if (token.fontStyle) span.dataset.fontStyle = token.fontStyle;
  if (token.color) span.style.setProperty("--kind-code-block-token", token.color);
  span.textContent = token.content;
  return span;
}

// Retry buttons the element filled in, kept across instances so a language change reaches one put back on the page.
const ownedRetry = new WeakSet<Element>();

/**
 * `<kind-code-block code="…" language="ts" aria-label="Code">` fills in its header, scroll area and diagram when it
 * has no children, or only a `kind-code-block-actions` holding your own buttons, which it puts in the header. It leaves
 * out the header (and with it Full screen and Retry) with the `headerless` attribute. Set `highlight` and `diagram` as
 * properties.
 */
export function defineCodeBlock(): void {
  if (customElements.get("kind-code-block")) return;
  defineInternalScrollArea();
  createParts(codeBlockPrimitive, {
    root: {
      tag: "kind-code-block",
      state: {
        wrap: {
          get: (api) => api.isWrapped(),
          set: (api, wrap) => api.setWrap(!!wrap),
        },
        showCode: {
          get: (api) => api.isShowingCode(),
          set: (api, showCode) => api.setShowCode(!!showCode),
        },
      },
      api: ["copy", "isWrapped", "setWrap", "toggleWrap", "isShowingCode", "setShowCode"],
      options: (el) => ({ messages: elementMessages(el) }),
      render: (el, instance) => {
        const actions = el.querySelector(":scope > kind-code-block-actions");
        const filled = !el.firstElementChild || (el.childElementCount === 1 && !!actions);
        if (filled) {
          actions?.remove();
          el.innerHTML = el.hasAttribute("headerless")
            ? `<kind-code-block-surface>${scrollAreaParts}</kind-code-block-surface>`
            : parts;
          if (actions) el.querySelector("kind-code-block-actions")?.replaceWith(actions);
        }
        const retry = el.querySelector("kind-code-block-retry > button");
        if (filled && retry) ownedRetry.add(retry);
        const label = el.querySelector("kind-code-block-language");
        const scrollArea = el.querySelector("ui-scroll-area");
        const code = el.querySelector("kind-code-block-code code");
        let drawn: Token[][] = [];
        const draw = () => {
          const { language, lines, streaming, t } = instance.get() as CodeBlockState;
          if (label && label.textContent !== (language ?? "")) label.textContent = language ?? "";
          if (retry && ownedRetry.has(retry) && retry.textContent !== t("retry"))
            retry.textContent = t("retry");
          scrollArea?.toggleAttribute("stick-to-end", streaming);
          if (!code || lines === drawn) return;
          lines.forEach((tokens, index) => {
            if (sameTokens(drawn[index], tokens)) return;
            const line = code.children[index] ?? code.appendChild(document.createElement("span"));
            line.setAttribute("data-line", "");
            line.replaceChildren(...tokens.map(tokenElement));
          });
          while (code.children.length > lines.length) code.lastElementChild?.remove();
          drawn = lines;
        };
        draw();
        return instance.subscribe(draw);
      },
    },
    surface: "kind-code-block-surface",
    header: "kind-code-block-header",
    actions: "kind-code-block-actions",
    retry: { tag: "kind-code-block-retry", target: wrappedButton, display: "contents" },
    "full-screen": { tag: "kind-code-block-full-screen", target: wrappedButton, display: "contents" },
    "zoom-out": { tag: "kind-code-block-zoom-out", target: wrappedButton, display: "contents" },
    "zoom-reset": { tag: "kind-code-block-zoom-reset", target: wrappedButton, display: "contents" },
    "zoom-in": { tag: "kind-code-block-zoom-in", target: wrappedButton, display: "contents" },
    language: "kind-code-block-language",
    view: { tag: "kind-code-block-view", target: wrappedButton, display: "contents" },
    wrap: { tag: "kind-code-block-wrap", target: wrappedButton, display: "contents" },
    copy: { tag: "kind-code-block-copy", target: wrappedButton, display: "contents" },
    code: { tag: "kind-code-block-code", target: wrappedChild("pre"), display: "contents" },
    diagram: "kind-code-block-diagram",
  });
}

export type KindCodeBlockEvents = {
  wrapchange: UiChangeEvent<boolean, CodeBlockWrapChangeReason>;
  showcodechange: UiChangeEvent<boolean, CodeBlockShowCodeChangeReason>;
};

export interface KindCodeBlockElement
  extends UiElement<KindCodeBlockEvents>,
    AttributeProperties<typeof codeBlockPrimitive, "api" | "highlight" | "wrap" | "showCode" | "diagram"> {
  wrap: boolean;
  showCode: boolean;
  highlight?: CodeBlockOptions["highlight"];
  diagram?: CodeBlockOptions["diagram"];
  api: Pick<CodeBlockApi, "copy" | "isWrapped" | "setWrap" | "toggleWrap" | "isShowingCode" | "setShowCode">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-code-block": KindCodeBlockElement;
    "kind-code-block-surface": HTMLElement;
    "kind-code-block-header": HTMLElement;
    "kind-code-block-actions": HTMLElement;
    "kind-code-block-retry": HTMLElement;
    "kind-code-block-full-screen": HTMLElement;
    "kind-code-block-zoom-out": HTMLElement;
    "kind-code-block-zoom-reset": HTMLElement;
    "kind-code-block-zoom-in": HTMLElement;
    "kind-code-block-language": HTMLElement;
    "kind-code-block-view": HTMLElement;
    "kind-code-block-wrap": HTMLElement;
    "kind-code-block-copy": HTMLElement;
    "kind-code-block-code": HTMLElement;
    "kind-code-block-diagram": HTMLElement;
  }
}
