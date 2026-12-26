import { createVirtualizer } from "@ui-sdk/core";
import type { DataTableRowView } from "./data-table.js";

export type TableWindow = { start: number; end: number; before: number; after: number };

export function bindTableWindow(
  body: HTMLElement,
  viewport: HTMLElement,
  estimate: number,
  rows: () => readonly DataTableRowView[],
  publish: (window: TableWindow) => void,
) {
  const virtual = createVirtualizer({
    count: () => rows().length,
    estimate: () => estimate,
    key: (index) => rows()[index]?.key ?? String(index),
    overscan: 8,
  });
  const update = () => {
    const items = virtual.items();
    const first = items[0];
    const last = items.at(-1);
    if (!first || !last) return;
    publish({
      start: first.index,
      end: last.index + 1,
      before: first.start,
      after: Math.max(0, virtual.size() - last.start - last.size),
    });
  };
  const measured = new Map<HTMLElement, { index: number; stop: () => void }>();
  const measure = () => {
    const elements = new Set(
      Array.from(body.children).filter((el): el is HTMLElement => el instanceof HTMLElement),
    );
    for (const [el, measurement] of measured) {
      if (elements.has(el) && indexOf(el) === measurement.index) continue;
      measurement.stop();
      measured.delete(el);
    }
    for (const el of elements) {
      const index = indexOf(el);
      if (!measured.has(el) && index >= 0 && index < rows().length)
        measured.set(el, { index, stop: virtual.measure(index, el) });
    }
  };
  const indexOf = (el: HTMLElement) => Number(el.ariaRowIndex) - 2;
  const observer = new MutationObserver(measure);
  observer.observe(body, { childList: true });
  const unsubscribe = virtual.subscribe(update);
  const disconnect = virtual.connect(viewport);
  measure();
  update();
  return {
    update(reordered: boolean) {
      if (reordered) virtual.refresh();
      update();
    },
    destroy() {
      observer.disconnect();
      unsubscribe();
      disconnect();
      for (const { stop } of measured.values()) stop();
    },
  };
}
