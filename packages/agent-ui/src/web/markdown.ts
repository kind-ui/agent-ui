import {
  type Diagram,
  elementMessages,
  type Highlight,
  type MarkdownBlock,
  type MarkdownCode,
  type MarkdownHeading,
  type MarkdownImage,
  type MarkdownInlineCode,
  type MarkdownLink,
  type MarkdownList,
  type MarkdownOptions,
  type MarkdownState,
  type MarkdownTableNode,
  type MdNode,
  markdownCode,
  markdownDetailsPrimitive,
  markdownHeading,
  markdownImage,
  markdownInlineCode,
  markdownLink,
  markdownList,
  markdownMathPrimitive,
  markdownTable,
  markdownViewPrimitive,
  type Typeset,
} from "@kind-ui/agent-ui/core";
import { createParts, wrappedButton } from "@ui-sdk/web";
import type { AttributeProperties, UiElement } from "@ui-sdk/web/events";
import { defineCodeBlock } from "./code-block.js";
import { defineMarkdownTable } from "./markdown-table.js";

/**
 * Makes the element for a node. It's called again only when that node changes, with the element it made last as
 * `current`: update and return that one, or return another to replace it.
 */
export type MarkdownComponent<Props> = (props: Props, current?: Element) => Element;

export type MarkdownLinkProps = MarkdownLink & { children: Node[] };
export type MarkdownImageProps = MarkdownImage;
export type MarkdownInlineCodeProps = MarkdownInlineCode;
export type MarkdownCodeProps = MarkdownCode;
export type MarkdownHeadingProps = MarkdownHeading & { children: Node[] };
export type MarkdownListProps = MarkdownList & { children: Node[] };
/** Its one child is the `<table>`, which a `kind-markdown-table` takes as its only child. */
export type MarkdownTableNodeProps = MarkdownTableNode & { children: Node[] };

/** What makes each kind of node instead of the default. Keep each function: a new one makes every block again. */
export type MarkdownComponents = {
  link?: MarkdownComponent<MarkdownLinkProps>;
  image?: MarkdownComponent<MarkdownImageProps>;
  inlineCode?: MarkdownComponent<MarkdownInlineCodeProps>;
  code?: MarkdownComponent<MarkdownCodeProps>;
  heading?: MarkdownComponent<MarkdownHeadingProps>;
  list?: MarkdownComponent<MarkdownListProps>;
  table?: MarkdownComponent<MarkdownTableNodeProps>;
};

type Context = {
  highlight: Highlight | undefined;
  streaming: boolean;
  typeset: Typeset | undefined;
  diagrams: Record<string, Diagram>;
  components: MarkdownComponents;
  codeLabel: string;
  tableLabel: string;
  cell: "th" | "td";
};

const tags: Partial<Record<MdNode["type"], string>> = {
  paragraph: "p",
  emphasis: "em",
  strong: "strong",
  delete: "del",
  blockquote: "blockquote",
  listItem: "li",
  inlineCode: "code",
  code: "kind-code-block",
  math: "kind-markdown-math",
  details: "kind-markdown-details",
  table: "kind-markdown-table",
  tableRow: "tr",
  thematicBreak: "hr",
  break: "br",
};

function tagOf(node: MdNode, context: Context): string | undefined {
  switch (node.type) {
    case "heading":
      return `h${node.depth}`;
    case "list":
      return node.ordered ? "ol" : "ul";
    case "link":
      return node.url === null ? "span" : "a";
    case "image":
      return node.url === null ? "span" : "img";
    case "tableCell":
      return context.cell;
    default:
      return tags[node.type];
  }
}

const DETAILS_PARTS = `<kind-markdown-details-trigger><button><kind-markdown-details-summary></kind-markdown-details-summary></button></kind-markdown-details-trigger><kind-markdown-details-content><div></div></kind-markdown-details-content>`;

const attribute = (el: Element, name: string, value: string | undefined) => {
  if (value === undefined) el.removeAttribute(name);
  else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
};

// What a host's component made an element from, and a link's children as it got them.
type Made = { component: unknown; from: string; children: ChildNode[] };
const made = new WeakMap<Node, Made>();

/** Draws `node` with the host's component for it, if there is one, reusing `current` when that component made it. */
function drawCustom(node: MdNode, context: Context, current: ChildNode | undefined): Element | undefined {
  const { components } = context;
  const component = components[node.type as keyof MarkdownComponents];
  if (!component) return undefined;
  const entry = current && made.get(current);
  const last = entry?.component === component ? entry : undefined;
  const own = last && (current as Element);
  const from = JSON.stringify([node, node.type === "code" && context.streaming]);
  let children: ChildNode[] = [];
  if (node.type === "link" || node.type === "heading" || node.type === "list")
    children = node.children.map((child, index) => draw(child, context, last?.children[index]));
  else if (node.type === "table") {
    const table =
      last?.children[0] instanceof HTMLTableElement ? last.children[0] : document.createElement("table");
    drawTable(table, node, context);
    children = [table];
  }
  if (last?.from === from && children.every((child, index) => child === last.children[index])) return own;
  let el: Element | undefined;
  switch (node.type) {
    case "link":
      el = components.link?.({ ...markdownLink(node), children }, own);
      break;
    case "image":
      el = components.image?.(markdownImage(node), own);
      break;
    case "inlineCode":
      el = components.inlineCode?.(markdownInlineCode(node), own);
      break;
    case "code":
      el = components.code?.(markdownCode(node, context), own);
      break;
    case "heading":
      el = components.heading?.({ ...markdownHeading(node), children }, own);
      break;
    case "list":
      el = components.list?.({ ...markdownList(node), children }, own);
      break;
    case "table":
      el = components.table?.({ ...markdownTable(node, context.tableLabel), children }, own);
  }
  if (el) made.set(el, { component, from, children });
  return el;
}

/** The node to show for `node`: `current` updated in place where it can be, else a new one. */
function draw(node: MdNode, context: Context, current?: ChildNode): ChildNode {
  if (node.type === "text") {
    if (!(current instanceof Text)) return document.createTextNode(node.value);
    if (current.data !== node.value) current.data = node.value;
    return current;
  }
  const custom = drawCustom(node, context, current);
  if (custom) return custom;
  const tag = tagOf(node, context) as string;
  const el =
    current instanceof Element && current.localName === tag && !made.has(current)
      ? current
      : document.createElement(tag);
  update(el, node, context);
  return el;
}

function patchChildren(parent: Element, nodes: MdNode[], context: Context, offset = 0): void {
  nodes.forEach((node, index) => {
    const current = parent.childNodes[offset + index];
    const next = draw(node, context, current);
    if (next === current) return;
    // A host's component may have moved `current` into the element it returned.
    if (current?.parentNode === parent) current.replaceWith(next);
    else parent.insertBefore(next, parent.childNodes[offset + index] ?? null);
  });
  while (parent.childNodes.length > offset + nodes.length) parent.lastChild?.remove();
}

// What each parent's blocks were last drawn from.
const drawnBlocks = new WeakMap<
  Element,
  { blocks: MarkdownBlock[]; components: MarkdownComponents; labels: string }
>();

/** A final block is the same object on every append, so only the blocks after it are drawn again. */
function drawBlocks(parent: Element, blocks: MarkdownBlock[], context: Context): void {
  const last = drawnBlocks.get(parent);
  const labels = `${context.codeLabel}\n${context.tableLabel}`;
  const kept = last?.components === context.components && last.labels === labels ? last.blocks : [];
  if (kept === blocks) return;
  blocks.forEach((block, index) => {
    if (block === kept[index]) return;
    let wrapper = parent.children[index];
    if (!wrapper) {
      // Set before the block joins the page, so a new block is one write.
      wrapper = document.createElement("div");
      wrapper.setAttribute("dir", "auto");
      parent.appendChild(wrapper);
    }
    attribute(wrapper, "data-block-key", block.key);
    patchChildren(wrapper, (block.node as { children: MdNode[] }).children, {
      ...context,
      streaming: context.streaming && !block.final,
    });
  });
  while (parent.children.length > blocks.length) parent.lastElementChild?.remove();
  drawnBlocks.set(parent, { blocks, components: context.components, labels });
}

function drawTable(
  table: HTMLTableElement,
  node: Extract<MdNode, { type: "table" }>,
  context: Context,
): void {
  if (!table.tHead) table.append(document.createElement("thead"), document.createElement("tbody"));
  const [head, ...body] = node.children;
  patchChildren(table.tHead as HTMLElement, head ? [head] : [], { ...context, cell: "th" });
  patchChildren(table.tBodies[0] as HTMLElement, body, { ...context, cell: "td" });
  for (const row of table.rows) {
    for (const [index, cell] of [...row.cells].entries())
      attribute(cell, "data-align", node.align[index] ?? undefined);
  }
}

function update(el: Element, node: MdNode, context: Context): void {
  switch (node.type) {
    case "inlineCode":
      if (el.textContent !== node.value) el.textContent = node.value;
      return;
    case "code": {
      const { code, language, streaming, highlight, diagram } = markdownCode(node, context);
      attribute(el, "aria-label", context.codeLabel);
      attribute(el, "code", code);
      attribute(el, "language", language);
      attribute(el, "streaming", streaming ? "" : undefined);
      const block = el as HTMLElement & { highlight?: Highlight | undefined; diagram?: Diagram | undefined };
      if (block.highlight !== highlight) block.highlight = highlight;
      if (block.diagram !== diagram) block.diagram = diagram;
      return;
    }
    case "math": {
      attribute(el, "tex", node.value);
      attribute(el, "display", node.display ? "" : undefined);
      const formula = el as HTMLElement & { typeset?: Typeset | undefined };
      if (formula.typeset !== context.typeset) formula.typeset = context.typeset;
      return;
    }
    case "link":
      if (node.url !== null) attribute(el, "href", node.url);
      patchChildren(el, node.children, context);
      return;
    case "image":
      if (node.url === null) el.textContent = node.alt;
      else {
        attribute(el, "src", node.url);
        attribute(el, "alt", node.alt);
      }
      return;
    case "list":
      attribute(el, "start", node.ordered && node.start !== undefined ? String(node.start) : undefined);
      patchChildren(el, node.children, context);
      return;
    case "listItem": {
      const task = node.checked !== undefined;
      let box = el.firstChild instanceof HTMLInputElement ? el.firstChild : undefined;
      if (task && !box) {
        box = Object.assign(document.createElement("input"), { type: "checkbox", disabled: true });
        el.prepend(box);
      } else if (!task && box) {
        box.remove();
        box = undefined;
      }
      if (box) box.checked = node.checked === true;
      attribute(el, "data-task", task ? "" : undefined);
      patchChildren(el, node.children, context, box ? 1 : 0);
      return;
    }
    case "details": {
      if (!el.firstChild) {
        attribute(el, "default-open", node.open ? "" : undefined);
        el.innerHTML = DETAILS_PARTS;
      }
      const part = (selector: string) => el.querySelector(`:scope > ${selector}`) as Element;
      patchChildren(
        part("kind-markdown-details-trigger > button > kind-markdown-details-summary"),
        node.summary,
        context,
      );
      drawBlocks(part("kind-markdown-details-content > div"), node.blocks, context);
      return;
    }
    case "table": {
      attribute(el, "aria-label", context.tableLabel);
      (el as HTMLElement & { markdown?: string }).markdown = node.markdown;
      (el as HTMLElement).style.setProperty("--kind-markdown-table-columns", String(node.align.length));
      drawTable(el.querySelector("table") ?? el.appendChild(document.createElement("table")), node, context);
      return;
    }
    case "text":
    case "thematicBreak":
    case "break":
      return;
    default:
      patchChildren(el, node.children, context);
  }
}

/**
 * `<kind-markdown source="…" streaming>` renders its blocks into itself. Set `highlight` and `components`, and
 * `extensions` before it joins the page, as properties.
 */
export function defineMarkdown(): void {
  if (customElements.get("kind-markdown")) return;
  defineCodeBlock();
  defineMarkdownTable();
  createParts(markdownMathPrimitive, { root: "kind-markdown-math" });
  createParts(markdownDetailsPrimitive, {
    root: {
      tag: "kind-markdown-details",
      state: {
        open: {
          get: (api) => api.isOpen(),
          set: (api, open) => api.setOpen(!!open),
        },
      },
    },
    trigger: { tag: "kind-markdown-details-trigger", target: wrappedButton, display: "contents" },
    summary: "kind-markdown-details-summary",
    content: "kind-markdown-details-content",
  });
  createParts(markdownViewPrimitive, {
    root: {
      tag: "kind-markdown",
      options: (el) => ({ messages: elementMessages(el) }),
      render: (el, instance) => {
        // Content written before upgrade, like a fallback, makes way for the blocks.
        for (const child of [...el.childNodes]) {
          if (!(child instanceof HTMLElement && child.dataset.blockKey)) child.remove();
        }
        const draw = () => {
          const { blocks, highlight, streaming, typeset, diagrams, components, codeLabel, tableLabel } =
            instance.get() as MarkdownState;
          drawBlocks(el, blocks, {
            highlight,
            streaming,
            typeset,
            diagrams,
            components: components as MarkdownComponents,
            codeLabel,
            tableLabel,
            cell: "td",
          });
        };
        draw();
        return instance.subscribe(draw);
      },
    },
  });
}

export interface KindMarkdownElement
  extends UiElement<Record<never, never>>,
    AttributeProperties<typeof markdownViewPrimitive, "engine" | "highlight" | "extensions" | "components"> {
  highlight?: MarkdownOptions["highlight"];
  extensions?: MarkdownOptions["extensions"];
  engine?: MarkdownOptions["engine"];
  components?: MarkdownComponents;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-markdown": KindMarkdownElement;
    "kind-markdown-math": HTMLElement;
    "kind-markdown-details": HTMLElement;
    "kind-markdown-details-trigger": HTMLElement;
    "kind-markdown-details-summary": HTMLElement;
    "kind-markdown-details-content": HTMLElement;
  }
}
