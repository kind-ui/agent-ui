import {
  type DataTableApi,
  type DataTableCell,
  type DataTableColumn,
  type DataTableColumnView,
  type DataTableRow,
  type DataTableRowView,
  type DataTableSort,
  type DataTableSortChangeReason,
  type DataTableState,
  dataTableBody,
  dataTablePrimitive,
} from "@kind-ui/agent-ui/experimental/genui/data-table";
import { createParts, wrappedButton, wrappedChild } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";
import { defineInternalScrollArea } from "./internal/scroll-area.js";

const PARTS = `<kind-data-table-caption></kind-data-table-caption><kind-data-table-header><kind-data-table-copy><button></button></kind-data-table-copy></kind-data-table-header><kind-internal-scroll-area><ui-scroll-area><ui-scroll-area-viewport><ui-scroll-area-content><kind-data-table-table><table><thead><tr></tr></thead></table></kind-data-table-table></ui-scroll-area-content></ui-scroll-area-viewport><ui-scroll-area-scrollbar orientation="horizontal"><ui-scroll-area-thumb></ui-scroll-area-thumb></ui-scroll-area-scrollbar></ui-scroll-area></kind-internal-scroll-area>`;

type Movable = Element & { moveBefore?: (node: Node, child: Node | null) => void };

// `moveBefore` keeps a focused link focused where the browser has it; `insertBefore` blurs it.
const place = (parent: Movable, node: Element, before: Element | null) => {
  if (parent.moveBefore && node.isConnected) parent.moveBefore(node, before);
  else parent.insertBefore(node, before);
};

/** Which of `order` (each row's place among the body's rows now, -1 for a new one) can stay: the longest run in order. */
const staying = (order: readonly number[]): Set<number> => {
  const tails: number[] = [];
  const previous: number[] = [];
  order.forEach((at, index) => {
    if (at < 0) return;
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((order[tails[middle] as number] as number) < at) low = middle + 1;
      else high = middle;
    }
    previous[index] = low > 0 ? (tails[low - 1] as number) : -1;
    tails[low] = index;
  });
  const kept = new Set<number>();
  for (let index = tails.at(-1) ?? -1; index >= 0; index = previous[index] as number) kept.add(index);
  return kept;
};

// Each heading row's columns by key, and what each was last drawn from, so a redraw reads no attributes.
const headings = new WeakMap<Element, Map<string, Element>>();
const labels = new WeakMap<Element, string>();

/** Draws a `kind-data-table-column` holding its sort button for each column, reusing each key's element. */
const drawColumns = (row: Element, columns: readonly DataTableColumnView[]) => {
  let existing = headings.get(row);
  // A cloned table's row holds headings this element didn't draw.
  if (!existing) row.replaceChildren();
  existing ??= new Map<string, Element>();
  headings.set(row, existing);
  const wanted = new Set(columns.map((column) => column.key));
  for (const [key, column] of existing) {
    if (wanted.has(key)) continue;
    column.remove();
    existing.delete(key);
  }
  let previous: Element | null = null;
  for (const { key, label } of columns) {
    let column = existing.get(key);
    if (!column) {
      const document = row.ownerDocument;
      column = document.createElement("kind-data-table-column");
      column.setAttribute("value", key);
      const sort = document.createElement("kind-data-table-sort");
      sort.setAttribute("value", key);
      sort.append(document.createElement("button"));
      column.append(document.createElement("th"));
      column.firstElementChild?.append(sort);
      existing.set(key, column);
    }
    if (labels.get(column) !== label) {
      labels.set(column, label);
      const button = column.querySelector("button");
      if (button) button.textContent = label;
    }
    const before: Element | null = previous ? previous.nextElementSibling : row.firstElementChild;
    if (column !== before) place(row, column, before);
    previous = column;
  }
};

const drawCell = (document: Document, cell: DataTableCell, first: boolean) => {
  const element = document.createElement(first ? "th" : "td");
  if (first) element.setAttribute("scope", "row");
  element.setAttribute("data-type", cell.type);
  element.setAttribute("data-align", cell.align);
  if (cell.href) {
    const link = document.createElement("a");
    link.setAttribute("href", cell.href);
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noreferrer");
    link.textContent = cell.text;
    element.append(link);
  } else if (cell.datetime) {
    const time = document.createElement("time");
    time.setAttribute("datetime", cell.datetime);
    time.textContent = cell.text;
    element.append(time);
  } else element.textContent = cell.text;
  return element;
};

// Each body's rows by key, and the view each was drawn from, so a streamed row draws only itself. Rows still in order
// stay where they are and only the others move, so re-sorting keeps focus as React's does.
const bodies = new WeakMap<Element, Map<string, Element>>();
const drawn = new WeakMap<Element, DataTableRowView>();

const drawRows = (body: Element, rows: readonly DataTableRowView[], start: number | null) => {
  let existing = bodies.get(body);
  if (!existing) body.replaceChildren();
  existing ??= new Map<string, Element>();
  bodies.set(body, existing);
  const wanted = new Set(rows.map((row) => row.key));
  for (const [key, element] of existing) {
    if (wanted.has(key)) continue;
    element.remove();
    existing.delete(key);
  }
  const elements = rows.map((row, index) => {
    let element = existing.get(row.key);
    if (!element) {
      element = body.ownerDocument.createElement("tr");
      existing.set(row.key, element);
    }
    const position = start === null ? null : String(start + index + 2);
    if (element.ariaRowIndex !== position) element.ariaRowIndex = position;
    const last = drawn.get(element);
    if (last !== row) {
      drawn.set(element, row);
      const { ownerDocument } = body;
      if (last?.cells.length !== row.cells.length) {
        element.replaceChildren(
          ...row.cells.map((cell, index) => drawCell(ownerDocument, cell, index === 0)),
        );
      } else {
        // Only the cells that changed, so a focused link in the row keeps focus.
        row.cells.forEach((cell, index) => {
          if (cell !== last.cells[index])
            element.children[index]?.replaceWith(drawCell(ownerDocument, cell, index === 0));
        });
      }
    }
    return element;
  });
  const now = new Map([...body.children].map((element, index) => [element, index]));
  const kept = staying(elements.map((element) => now.get(element) ?? -1));
  let before: Element | null = null;
  for (let index = elements.length - 1; index >= 0; index--) {
    const element = elements[index] as Element;
    if (!kept.has(index)) place(body, element, before);
    before = element;
  }
};

/**
 * `<kind-data-table>` fills in its parts when it has no children, and draws its caption, headings and rows from
 * `columns` and `rows`, which are properties. A sort button fires `sortchange` with the new sort as `detail.value`:
 * `sort` sets the sort, and `preventDefault()` refuses a press.
 */
export function defineDataTable(): void {
  if (customElements.get("kind-data-table")) return;
  defineInternalScrollArea();
  createParts(dataTablePrimitive, {
    root: {
      tag: "kind-data-table",
      state: {
        sort: {
          get: (api) => api.getSort(),
          set: (api, sort) =>
            sort
              ? api.sortBy((sort as DataTableSort).key, (sort as DataTableSort).direction)
              : api.clearSort?.(),
        },
      },
      // `clearSort` is a getter, offered only while sorted, which a copied list of methods would freeze.
      api: ["getColumns", "getSort", "sortBy", "copy"],
      render: (el, instance) => {
        if (!el.firstElementChild) el.innerHTML = PARTS;
        const draw = () => {
          const state = instance.get() as DataTableState;
          const caption = el.querySelector("kind-data-table-caption");
          if (caption && caption.textContent !== state.caption) caption.textContent = state.caption;
          const table = el.querySelector("kind-data-table-table > table") as HTMLTableElement | null;
          if (!table) return;
          const heading = table.tHead?.rows[0];
          if (heading) drawColumns(heading, state.columns);
          // Built here rather than in the markup, since the parser moves a custom element inside a table out of it.
          let body = table.querySelector(":scope > kind-data-table-body > tbody");
          if (!body) {
            const part = el.ownerDocument.createElement("kind-data-table-body");
            body = part.appendChild(el.ownerDocument.createElement("tbody"));
            table.append(part);
          }
          const { rows, start } = dataTableBody(state);
          drawRows(body, rows, start);
        };
        draw();
        return instance.subscribe(draw);
      },
    },
    caption: "kind-data-table-caption",
    header: "kind-data-table-header",
    copy: { tag: "kind-data-table-copy", target: wrappedButton, display: "contents" },
    table: { tag: "kind-data-table-table", target: wrappedChild("table"), display: "contents" },
    column: { tag: "kind-data-table-column", target: wrappedChild("th"), display: "contents" },
    sort: { tag: "kind-data-table-sort", target: wrappedButton, display: "contents" },
    body: { tag: "kind-data-table-body", target: wrappedChild("tbody"), display: "contents" },
  });
}

export type KindDataTableEvents = {
  sortchange: UiChangeEvent<DataTableSort | null, DataTableSortChangeReason>;
};

export interface KindDataTableElement
  extends UiElement<KindDataTableEvents>,
    AttributeProperties<typeof dataTablePrimitive, "api" | "sort" | "columns" | "rows" | "defaultSort"> {
  columns?: DataTableColumn[];
  rows?: DataTableRow[];
  sort: DataTableSort | null;
  defaultSort?: DataTableSort | null;
  api: Pick<DataTableApi, "getColumns" | "getSort" | "sortBy" | "copy">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-data-table": KindDataTableElement;
    "kind-data-table-caption": HTMLElement;
    "kind-data-table-header": HTMLElement;
    "kind-data-table-copy": HTMLElement;
    "kind-data-table-table": HTMLElement;
    "kind-data-table-column": HTMLElement;
    "kind-data-table-sort": HTMLElement;
    "kind-data-table-body": HTMLElement;
  }
}
