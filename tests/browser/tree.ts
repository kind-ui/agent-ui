import type { Page } from "@playwright/test";
import { settled } from "./agent-conformance.js";

/**
 * The page's body as lines a diff reads (plan D6): element names with custom element wrappers dropped, `role`,
 * every `aria-*` and `data-*` attribute, `hidden`, `inert`, `disabled`, sorted classes and text, adjacent text nodes
 * joined. Whitespace at a text node's ends counts only where it renders, so a space between inline siblings that one
 * layer shows and another collapses is a difference, and template whitespace that collapses isn't. Ids are compared by reference: each becomes `#<n>` in document order, and so does any attribute value that
 * names one. Inline styles, `tabindex`, scripts, the announcer region, hidden form inputs and the fixture root's mount
 * markers are left out.
 */
export function normalizedTree(page: Page, omit: readonly Omitted[] = []): Promise<string[]> {
  return page.evaluate((omit) => {
    // A hidden form input carries nothing a person sees or hears, and `@ui-sdk/svelte` puts Number Input's beside its
    // root rather than inside it.
    const skip = 'script, style, template, vite-error-overlay, [data-ui-sdk-announcer], input[type="hidden"]';
    const kept = /^(role|aria-.+|data-.+|class|hidden|inert|disabled|id)$/;
    const ids = new Map<string, string>();
    for (const el of document.body.querySelectorAll("[id]"))
      if (!el.closest(skip) && el.id !== "root") ids.set(el.id, `#${ids.size}`);
    const reference = (value: string) =>
      value
        .split(/\s+/)
        .map((token) => ids.get(token) ?? token)
        .join(" ");
    const lines: string[] = [];
    const range = document.createRange();
    const block = (node: Node) => {
      let el = node.parentElement;
      while (el && /^(inline|contents)/.test(getComputedStyle(el).display)) el = el.parentElement;
      return el ?? document.body;
    };
    // The next non-whitespace character after `offset` in `node`'s block, as a node and offset.
    const nextCharacter = (node: Text, offset: number): [Text, number] | undefined => {
      const walker = document.createTreeWalker(block(node), NodeFilter.SHOW_TEXT);
      walker.currentNode = node;
      let current: Text | null = node;
      let from = offset;
      while (current) {
        const index = current.data.slice(from).search(/\S/);
        if (index >= 0) return [current, from + index];
        current = walker.nextNode() as Text | null;
        from = 0;
      }
      return undefined;
    };
    const shows = (node: Text, start: number, end: number) => {
      range.setStart(node, start);
      range.setEnd(node, end);
      const rects = [...range.getClientRects()];
      if (rects.some((rect) => rect.width > 0)) return true;
      // A space where a line wraps hangs at the line's end with no width, but still separates the words around it.
      const space = rects[0];
      const next = space && nextCharacter(node, end);
      if (!next) return false;
      range.setStart(next[0], next[1]);
      range.setEnd(next[0], next[1] + 1);
      const after = range.getClientRects()[0];
      return !!after && after.top >= space.bottom;
    };
    // A text node's text with its leading and trailing whitespace kept as one space only where it renders. Text
    // that doesn't render (hidden, in a closed popup) keeps its whitespace and is trimmed as a run.
    let shown = false;
    const boxed = (node: Text) => {
      let el = node.parentElement;
      while (el && getComputedStyle(el).display === "contents") el = el.parentElement;
      return el?.checkVisibility() ?? false;
    };
    const rendered = (node: Text) => {
      const value = node.data;
      if (!boxed(node)) return value;
      shown = true;
      const lead = /^\s*/.exec(value)?.[0].length ?? 0;
      if (lead === value.length) return lead && shows(node, 0, lead) ? " " : "";
      const trail = /\s*$/.exec(value)?.[0].length ?? 0;
      const end = value.length - trail;
      return `${lead && shows(node, 0, lead) ? " " : ""}${value.slice(lead, end)}${trail && shows(node, end, value.length) ? " " : ""}`;
    };
    // Text nodes with no element line between them read as one, since layers split text differently: React
    // renders `Pressed {n}` as two nodes, Svelte as one.
    let text = "";
    const flush = (depth: number) => {
      const joined = shown ? text.replace(/\s+/g, " ") : text.replace(/\s+/g, " ").trim();
      if (joined) lines.push(`${"  ".repeat(depth)}"${joined}"`);
      text = "";
      shown = false;
    };
    const walk = (node: Node, depth: number) => {
      for (const child of node.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          text += rendered(child as Text);
          continue;
        }
        if (!(child instanceof Element) || child.matches(skip)) continue;
        const name = child.localName;
        if (name.includes("-")) {
          walk(child, depth);
          continue;
        }
        flush(depth);
        const attributes = [...child.attributes]
          .filter(
            (attribute) =>
              kept.test(attribute.name) &&
              !["data-ssr", "data-v-app"].includes(attribute.name) &&
              !omit.some(
                ({ selector, attributes }) => attributes.includes(attribute.name) && child.matches(selector),
              ),
          )
          .map(({ name: key, value }) =>
            key === "class"
              ? `class="${value.split(/\s+/).filter(Boolean).sort().join(" ")}"`
              : `${key}="${reference(value)}"`,
          )
          .sort();
        lines.push(`${"  ".repeat(depth)}<${[name, ...attributes].join(" ")}>`);
        walk(child, depth + 1);
        flush(depth + 1);
      }
    };
    walk(document.body, 0);
    flush(0);
    return lines;
  }, omit);
}

/** Attributes left out of a tree on the elements `selector` matches. */
export type Omitted = { selector: string; attributes: readonly string[] };

/** Waits for what a parity page's `ready` selects, in each of `pages`. */
export const waitUntilReady = (ready: string | undefined, pages: readonly Page[]) =>
  Promise.all(pages.map((page) => ready && page.locator(ready).first().waitFor({ state: "attached" })));

/** The tree once animations have settled and two reads a frame apart agree. */
export async function stableTree(page: Page, omit: readonly Omitted[] = []) {
  await settled(page);
  let previous = await normalizedTree(page, omit);
  for (let tries = 0; tries < 20; tries++) {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const next = await normalizedTree(page, omit);
    if (JSON.stringify(next) === JSON.stringify(previous)) return next;
    previous = next;
  }
  return previous;
}
