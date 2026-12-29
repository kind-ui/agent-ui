import {
  type AnsiLine,
  elementMessages,
  type StepOpenChangeReason,
  type TerminalApi,
  type TerminalCopyReason,
  type TerminalOptions,
  type TerminalResizeReason,
  type TerminalState,
  terminalPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts, wrappedButton } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";
import "@ui-sdk/web/resizable";
import {
  APPROVAL_KINDS,
  type ApprovalAttributes,
  approvalOptions,
  defineConfirmation,
  type KindConfirmationElement,
  type KindConfirmationEvents,
  writeApproval,
} from "./confirmation.js";

const SCREEN = `<div data-terminal-screen data-kind-code><div data-terminal-header><kind-terminal-command></kind-terminal-command><kind-terminal-copy><button></button></kind-terminal-copy></div><kind-terminal-viewport><kind-terminal-output></kind-terminal-output></kind-terminal-viewport><kind-terminal-jump><button hidden></button></kind-terminal-jump></div>`;
const defaultParts = (deferred: boolean) =>
  `<kind-terminal-trigger><button><kind-terminal-icon></kind-terminal-icon><kind-terminal-title></kind-terminal-title><kind-terminal-exit></kind-terminal-exit><kind-terminal-meta></kind-terminal-meta></button></kind-terminal-trigger><kind-terminal-approval></kind-terminal-approval><kind-terminal-content>${deferred ? `<template>${SCREEN}</template>` : SCREEN}</kind-terminal-content>`;
const defaultTerminals = new WeakSet<Element>();
const mounted = new WeakSet<Element>();

const RESIZABLE_PARTS = `<ui-resizable orientation="vertical" step="4" data-terminal-resize-track><ui-resizable-panel min-size="2.5rem" data-terminal-resize-panel></ui-resizable-panel><ui-resizable-handle data-terminal-resize-grip></ui-resizable-handle><ui-resizable-panel inert></ui-resizable-panel></ui-resizable>`;

type Movable = Element & { moveBefore?: (node: Node, before: Node | null) => void };

const OWNED_RESIZE = new WeakSet<Element>();

const wrapViewport = (el: Element, resizable: boolean, size: string | number) => {
  const screen = el.querySelector<Movable>(":scope > kind-terminal-content > [data-terminal-screen]");
  if (!screen) return;
  let frame = screen.querySelector(":scope > kind-terminal-resize");
  if (resizable) {
    const viewport = screen.querySelector(":scope > kind-terminal-viewport");
    if (!viewport) return;
    if (frame && !OWNED_RESIZE.has(frame)) return;
    if (!frame) {
      frame = el.ownerDocument.createElement("kind-terminal-resize");
      OWNED_RESIZE.add(frame);
      frame.innerHTML = RESIZABLE_PARTS;
      frame.querySelector("[data-terminal-resize-panel]")?.setAttribute("default-size", String(size));
      viewport.before(frame);
    }
    const panel = frame.querySelector<Movable>("[data-terminal-resize-panel]");
    if (panel?.querySelector(":scope > kind-terminal-viewport")) return;
    if (panel?.moveBefore) panel.moveBefore(viewport, null);
    else panel?.append(viewport);
  } else if (frame && OWNED_RESIZE.has(frame)) {
    const viewport = frame.querySelector("kind-terminal-viewport");
    if (viewport) {
      if (screen.moveBefore) screen.moveBefore(viewport, frame);
      else frame.before(viewport);
    }
    frame.remove();
  }
};

// Parts this element wrote text into. A part someone wrote into keeps what they wrote, as React's children do. Kept
// across instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();

const fill = (part: Element | null, text: string) => {
  if (!part || !(owned.has(part) || !part.textContent)) return;
  owned.add(part);
  if (part.textContent !== text) part.textContent = text;
};

// The pieces each title was last drawn from, odd ones code.
const titles = new WeakMap<Element, readonly string[]>();

const fillTitle = (part: Element | null, spans: readonly string[]) => {
  if (!part || !(owned.has(part) || !part.textContent) || titles.get(part) === spans) return;
  owned.add(part);
  titles.set(part, spans);
  part.replaceChildren(
    ...spans.map((piece, index) => {
      if (!(index % 2)) return piece;
      const code = part.ownerDocument.createElement("code");
      code.textContent = piece;
      return code;
    }),
  );
};

// The line each element was last drawn from, so a redraw writes only lines that changed.
const drawn = new WeakMap<Element, AnsiLine>();

const drawLine = (el: Element, line: AnsiLine) => {
  if (drawn.get(el) === line) return;
  drawn.set(el, line);
  el.replaceChildren(
    ...line.spans.map((span) => {
      const run = el.ownerDocument.createElement("span");
      run.textContent = span.text;
      if (span.fg) run.style.color = span.fg;
      if (span.bg) run.style.backgroundColor = span.bg;
      for (const name of ["bold", "dim", "italic", "underline", "strike"] as const) {
        if (span[name]) run.setAttribute(`data-${name}`, "");
      }
      return run;
    }),
  );
};

// Each output's line elements by index, so drawing reads no attributes.
const lineElements = new WeakMap<Element, Map<number, Element>>();

/** Draws a `kind-terminal-line` for each line in view, reusing each index's element. */
const drawLines = (output: Element, state: TerminalState) => {
  const existing = lineElements.get(output) ?? new Map<number, Element>();
  const wanted = new Set(state.rows.map((row) => row.index));
  // Lines that left go first, so the rest are already in order.
  for (const [index, line] of existing) {
    if (wanted.has(index)) continue;
    line.remove();
    existing.delete(index);
  }
  let previous: Element | null = null;
  for (const row of state.rows) {
    let line = existing.get(row.index);
    if (!line) {
      line = output.ownerDocument.createElement("kind-terminal-line");
      line.setAttribute("index", String(row.index));
      existing.set(row.index, line);
    }
    const shown = state.lines[row.index];
    if (shown) drawLine(line, shown);
    const before: Element | null = previous ? previous.nextElementSibling : output.firstElementChild;
    if (line !== before) output.insertBefore(line, before);
    previous = line;
  }
  lineElements.set(output, existing);
};

/**
 * `<kind-terminal>` fills in its parts when it has no children, and draws the lines in view into its
 * `kind-terminal-output`. Set `output` as a property and give it the whole output on each update. Copying fires
 * `terminalcopy`, with the output without escapes as `detail.value`. While `approval` is set (a property), an empty
 * `<kind-terminal-approval>` gets a `kind-confirmation`, which offers Deny with the `can-deny` attribute, Always allow
 * with `can-always-allow` and Run with `can-approve`, which fire `deny`, `alwaysallow` and `approve` on the terminal.
 */
export function defineTerminal(): void {
  if (customElements.get("kind-terminal")) return;
  defineConfirmation();
  createParts(terminalPrimitive, {
    root: {
      tag: "kind-terminal",
      kinds: APPROVAL_KINDS,
      // Without the attribute the callback is left out; with it, `@ui-sdk/web` fills it in with an event.
      options: (el) => ({
        ...approvalOptions(el as KindTerminalElement),
        messages: elementMessages(el),
        ...(mounted.has(el) && { lazy: false }),
      }),
      state: {
        open: {
          get: (api) => api.isOpen(),
          set: (api, open) => api.setOpen(!!open),
        },
      },
      // A native `copy` event bubbles from the selection.
      events: { onCopy: "terminalcopy" },
      // `copy` is a getter, offered only with output, which a copied list of methods would freeze.
      api: ["isOpen", "setOpen", "expand", "collapse", "toggle", "scrollToEnd"],
      render: (el, instance) => {
        const { resizable, contentMounted } = instance.get() as TerminalState;
        const lazyContent = contentMounted !== undefined || mounted.has(el);
        if (!el.firstElementChild) {
          defaultTerminals.add(el);
          el.innerHTML = defaultParts(contentMounted === false);
        }
        const api = instance.api as TerminalApi;
        const size = () => api.resizeState(instance.get() as TerminalState).defaultSize;
        wrapViewport(el, resizable, size());
        const draw = () => {
          const state = instance.get() as TerminalState;
          if (lazyContent && state.contentMounted !== false) {
            mounted.add(el);
            for (const template of el.querySelectorAll<HTMLTemplateElement>(
              "kind-terminal-content > template",
            )) {
              if (template.closest("kind-terminal") === el) template.replaceWith(template.content);
            }
          }
          fillTitle(el.querySelector("kind-terminal-title"), api.titleSpans(state));
          if (state.exitCode)
            fill(el.querySelector("kind-terminal-exit"), state.t("exit", { code: String(state.exitCode) }));
          fill(el.querySelector("kind-terminal-meta"), state.meta);
          // Filled only once there's an approval, so a terminal without one holds no Confirmation.
          const part = state.approval && el.querySelector("kind-terminal-approval");
          if (part) {
            if (!part.firstElementChild) part.innerHTML = "<kind-confirmation></kind-confirmation>";
            const confirmation = part.querySelector<KindConfirmationElement>(":scope > kind-confirmation");
            if (confirmation) writeApproval(confirmation, api.approvalState(state));
          }
          fill(el.querySelector("kind-terminal-command"), state.command);
          let outputStatus = el.querySelector("kind-terminal-output-status");
          if (!outputStatus && state.outputMessage && defaultTerminals.has(el)) {
            const header = el.querySelector(
              ":scope > kind-terminal-content > [data-terminal-screen] > [data-terminal-header]",
            );
            if (header) {
              outputStatus = el.ownerDocument.createElement("kind-terminal-output-status");
              header.after(outputStatus);
            }
          }
          fill(outputStatus, state.outputMessage);
          fill(el.querySelector("kind-terminal-jump > button"), state.t("jumpToLatest"));
          const grip = el.querySelector(
            ":scope > kind-terminal-content kind-terminal-resize > ui-resizable > [data-terminal-resize-grip]",
          );
          if (grip && OWNED_RESIZE.has(grip.closest("kind-terminal-resize") as Element)) {
            const label = state.t("resizeOutput");
            if (grip.ariaLabel !== label) grip.ariaLabel = label;
          }
          const output = el.querySelector("kind-terminal-output");
          if (output) drawLines(output, state);
        };
        draw();
        const unsubscribe = instance.subscribe(draw);
        if (!resizable && !lazyContent) return unsubscribe;
        const arrivals = new MutationObserver((records) => {
          if (
            records.some(({ addedNodes }) =>
              [...addedNodes].some(
                (node) =>
                  node instanceof Element &&
                  node.matches(
                    "kind-terminal-content, kind-terminal-content > template, [data-terminal-screen], [data-terminal-screen] > kind-terminal-viewport",
                  ) &&
                  node.closest("kind-terminal") === el,
              ),
            )
          ) {
            if (resizable) wrapViewport(el, resizable, size());
            draw();
          }
        });
        arrivals.observe(el, { childList: true, subtree: true });
        return () => {
          arrivals.disconnect();
          unsubscribe();
        };
      },
    },
    trigger: { tag: "kind-terminal-trigger", target: wrappedButton, display: "contents" },
    icon: "kind-terminal-icon",
    title: "kind-terminal-title",
    exit: "kind-terminal-exit",
    meta: "kind-terminal-meta",
    approval: "kind-terminal-approval",
    content: "kind-terminal-content",
    command: "kind-terminal-command",
    copy: { tag: "kind-terminal-copy", target: wrappedButton, display: "contents" },
    resize: "kind-terminal-resize",
    "output-status": "kind-terminal-output-status",
    viewport: "kind-terminal-viewport",
    output: "kind-terminal-output",
    line: "kind-terminal-line",
    jump: { tag: "kind-terminal-jump", target: wrappedButton, display: "contents" },
  });
}

export type KindTerminalEvents = {
  openchange: UiChangeEvent<boolean, StepOpenChangeReason>;
  terminalcopy: UiChangeEvent<string, TerminalCopyReason>;
  outputheightchange: UiChangeEvent<number, TerminalResizeReason>;
  approve: KindConfirmationEvents["approve"];
  deny: KindConfirmationEvents["deny"];
  alwaysallow: KindConfirmationEvents["alwaysallow"];
};

export interface KindTerminalElement
  extends UiElement<KindTerminalEvents>,
    ApprovalAttributes,
    AttributeProperties<typeof terminalPrimitive, "api" | "open" | "approval" | "messages" | "labels">,
    Pick<TerminalOptions, "messages" | "labels"> {
  open: boolean;
  approval?: TerminalOptions["approval"];
  api: Pick<TerminalApi, "isOpen" | "setOpen" | "expand" | "collapse" | "toggle" | "scrollToEnd">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-terminal": KindTerminalElement;
    "kind-terminal-trigger": HTMLElement;
    "kind-terminal-icon": HTMLElement;
    "kind-terminal-title": HTMLElement;
    "kind-terminal-exit": HTMLElement;
    "kind-terminal-meta": HTMLElement;
    "kind-terminal-approval": HTMLElement;
    "kind-terminal-content": HTMLElement;
    "kind-terminal-command": HTMLElement;
    "kind-terminal-copy": HTMLElement;
    "kind-terminal-resize": HTMLElement;
    "kind-terminal-output-status": HTMLElement;
    "kind-terminal-viewport": HTMLElement;
    "kind-terminal-output": HTMLElement;
    "kind-terminal-line": HTMLElement;
    "kind-terminal-jump": HTMLElement;
  }
}
