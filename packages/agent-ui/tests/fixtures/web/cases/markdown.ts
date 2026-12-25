import type { Highlight, MarkdownEngine, MarkdownExtension } from "@kind-ui/agent-ui/core";
import { defineCodeBlock, type KindCodeBlockElement } from "../../../../src/web/code-block.js";
import { defineMarkdown, type MarkdownComponents } from "../../../../src/web/markdown.js";
import {
  answer,
  deferredHighlight,
  details,
  extensions,
  longAnswer,
  mathAndDiagrams,
  recordedEngine,
  references,
  resolveReference,
  shikiHighlight,
  unsafe,
  wideTable,
} from "../../shared/markdown.js";

const frame = "m-4 w-[36rem] text-[var(--kind-color-fg)]";

type MarkdownElement = HTMLElement & {
  engine?: MarkdownEngine;
  extensions?: MarkdownExtension[];
  components?: MarkdownComponents;
};
type CodeElement = KindCodeBlockElement & { highlight?: Highlight };

function markdown(root: HTMLElement, source: string, className = frame): MarkdownElement {
  defineMarkdown();
  const el = document.createElement("kind-markdown") as MarkdownElement;
  el.className = className;
  el.setAttribute("source", source);
  root.append(el);
  return el;
}

function code(root: HTMLElement, attributes: string): CodeElement {
  defineCodeBlock();
  root.innerHTML = `<kind-code-block aria-label="Code" class="${frame}" language="ts" ${attributes}></kind-code-block>`;
  return root.querySelector("kind-code-block") as CodeElement;
}

function stream(root: HTMLElement, text: string, added?: MarkdownExtension[]) {
  defineMarkdown();
  const { engine, records } = recordedEngine(added);
  const el = document.createElement("kind-markdown") as MarkdownElement;
  el.className = frame;
  el.engine = engine;
  // Read as the element joins the page.
  if (added) el.extensions = added;
  el.setAttribute("streaming", "");
  root.append(el);
  let source = "";
  Object.assign(window, {
    kindMarkdown: {
      source: text,
      records,
      append: (chunk: string) => {
        source += chunk;
        el.setAttribute("source", source);
      },
      finish: () => el.removeAttribute("streaming"),
    },
  });
}

function element(
  name: string,
  attributes: Record<string, string | undefined>,
  ...children: (Node | string)[]
) {
  const el = document.createElement(name);
  for (const [key, value] of Object.entries(attributes)) if (value !== undefined) el.setAttribute(key, value);
  el.append(...children);
  return el;
}

const renders: string[] = [];

const hostComponents: MarkdownComponents = {
  link: ({ href, source, title, text, children }) => {
    renders.push(source);
    const to = resolveReference(source) ?? href;
    return to
      ? element("a", { href: to, title, "data-text": text }, ...children)
      : element("s", {}, ...children);
  },
  image: ({ src, alt, title, linked }) => {
    renders.push(alt);
    const image = element("img", { src, alt, title });
    return linked ? image : element("button", { type: "button" }, image);
  },
  inlineCode: ({ code: value, linked }) => {
    const to = linked ? undefined : resolveReference(value);
    const inline = element("code", {}, value);
    return to ? element("a", { href: to }, inline) : inline;
  },
  code: ({ code: value, language, meta }) =>
    element(
      "figure",
      {},
      element("figcaption", {}, meta ?? ""),
      element("kind-code-block", { "aria-label": "Code", code: value, language }),
    ),
};

function streamCode(root: HTMLElement): CodeElement {
  const el = code(root, 'code="" streaming line-numbers');
  Object.assign(window, {
    kindCode: {
      append: (chunk: string) => el.setAttribute("code", (el.getAttribute("code") ?? "") + chunk),
    },
  });
  return el;
}

export const cases = {
  stream: (root: HTMLElement) => stream(root, longAnswer),
  extensions: (root: HTMLElement) => stream(root, mathAndDiagrams, extensions),
  answer: (root: HTMLElement) => void markdown(root, answer),
  unsafe: (root: HTMLElement) => void markdown(root, unsafe),
  table: (root: HTMLElement) => void markdown(root, wideTable, "m-4 w-80"),
  details: (root: HTMLElement) => void markdown(root, details),
  components: (root: HTMLElement) => {
    const el = markdown(root, references);
    el.components = hostComponents;
    let source = references;
    Object.assign(window, {
      kindMarkdown: {
        renders,
        append: (chunk: string) => {
          source += chunk;
          el.setAttribute("streaming", "");
          el.setAttribute("source", source);
          // As a host would write it: a new object holding the same functions.
          el.components = { ...hostComponents };
        },
      },
    });
  },
  highlight: (root: HTMLElement) => {
    const { highlight, requests } = deferredHighlight();
    const el = code(root, 'code="const a = 1;"');
    el.highlight = highlight;
    Object.assign(window, {
      kindCode: { requests, setCode: (next: string) => el.setAttribute("code", next) },
    });
  },
  "code-stream": (root: HTMLElement) => void streamCode(root),
  shiki: (root: HTMLElement) => {
    streamCode(root).highlight = shikiHighlight;
  },
};
