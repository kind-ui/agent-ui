import { bindLayer, position } from "@ui-sdk/core";
import type { TurnPreview } from "./follow-minimap.js";

let nextId = 0;

const DAY = 86_400_000;

/**
 * When a turn was sent, read in the page's language and time zone: "Yesterday, 10:14 PM", "Tuesday, 9:41 AM", else
 * "Nov 14, 10:14 PM". Empty for a value that isn't a date-time. Written with `Intl` here, rather than `core/time`, so
 * the deferred chunk shares no module with the eager one.
 */
export function turnTime(iso: string, locale?: string, timeZone?: string, now = Date.now()): string {
  const at = Date.parse(iso);
  if (!/T\d/.test(iso) || Number.isNaN(at)) return "";
  const zone = { timeZone };
  try {
    const day = new Intl.DateTimeFormat("en-CA", { ...zone, dateStyle: "short" });
    const ago = Math.round((Date.parse(day.format(now)) - Date.parse(day.format(at))) / DAY);
    const time = new Intl.DateTimeFormat(locale, { ...zone, hour: "numeric", minute: "2-digit" }).format(at);
    const words =
      ago === 0 || ago === 1
        ? new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-ago, "day")
        : new Intl.DateTimeFormat(locale, {
            ...zone,
            ...(ago > 1 && ago < 7 ? { weekday: "long" } : { month: "short", day: "numeric" }),
          }).format(at);
    return `${words.charAt(0).toLocaleUpperCase(locale)}${words.slice(1)}, ${time}`.replace(
      /[\u2009\u202f]/g,
      " ",
    );
  } catch {
    return "";
  }
}

/**
 * The card a turn mark shows while hovered or focused: its title on one line, an excerpt and when it was sent. One per
 * rail, placed beside the mark it describes in the top layer, so no ancestor clips it.
 */
export function createTurnPreviewCard(container: HTMLElement) {
  const doc = container.ownerDocument;
  const id = `kind-turn-preview-${++nextId}`;
  let card: HTMLDivElement | undefined;
  let anchor: HTMLElement | undefined;
  let dispose: (() => void) | undefined;
  let hide: ReturnType<typeof setTimeout> | undefined;

  const line = (
    parent: HTMLElement,
    tag: "strong" | "span" | "time",
    slot: string,
    text: string | undefined,
  ) => {
    let el = parent.querySelector<HTMLElement>(`:scope > [data-turn-preview-${slot}]`);
    if (!text) {
      el?.remove();
      return;
    }
    if (!el) {
      el = doc.createElement(tag);
      el.setAttribute(`data-turn-preview-${slot}`, "");
      parent.append(el);
    }
    if (el.textContent !== text) el.textContent = text;
    return el;
  };
  const write = (preview: TurnPreview) => {
    if (!card || !anchor) return;
    line(card, "strong", "title", preview.title.trim());
    const excerpt = line(card, "span", "excerpt", preview.excerpt?.trim());
    const time = preview.time ? turnTime(preview.time, doc.documentElement.lang || undefined) : "";
    const stamp = line(card, "time", "time", time);
    if (stamp && preview.time) stamp.setAttribute("datetime", preview.time);
    // The time goes after the excerpt, whichever is written first.
    if (excerpt && stamp && excerpt.nextSibling !== stamp) card.append(stamp);
    const describes = Boolean(excerpt || stamp);
    if (describes) anchor.setAttribute("aria-describedby", id);
    else anchor.removeAttribute("aria-describedby");
  };
  const close = () => {
    clearTimeout(hide);
    dispose?.();
    dispose = undefined;
    anchor?.removeAttribute("aria-describedby");
    anchor = undefined;
    card?.remove();
    card = undefined;
  };

  return {
    /** Shows `preview` beside `mark`, or closes the card when there's nothing to show. */
    show(mark: HTMLElement, preview: TurnPreview | null | undefined) {
      clearTimeout(hide);
      if (!preview?.title?.trim()) {
        close();
        return;
      }
      if (anchor !== mark) {
        close();
        anchor = mark;
        card = doc.createElement("div");
        card.id = id;
        card.setAttribute("role", "tooltip");
        card.dataset.turnPreview = "";
        container.append(card);
        const placed = card;
        const unlayer = bindLayer(placed, {
          topLayer: true,
          contains: (target) => mark.contains(target) || placed.contains(target),
          onDismiss: close,
        });
        const unposition = position(mark, placed, { side: "inline-start", sideOffset: 8 });
        dispose = () => {
          unposition();
          unlayer();
        };
      }
      write(preview);
    },
    /** Writes the open card's preview again, as a turn's text streams in. */
    refresh(preview: TurnPreview | null | undefined) {
      if (!anchor) return;
      if (preview?.title?.trim()) write(preview);
      else close();
    },
    /** Closes after a moment, so the pointer can cross the gap between two marks without the card flickering. */
    leave(delay = 80) {
      clearTimeout(hide);
      hide = setTimeout(() => {
        if (!anchor?.matches(":focus-visible")) close();
      }, delay);
    },
    get anchor() {
      return anchor;
    },
    contains: (target: EventTarget | null) => target instanceof Node && card?.contains(target) === true,
    close,
  };
}
