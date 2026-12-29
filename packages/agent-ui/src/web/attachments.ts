import {
  type AttachmentItem,
  type AttachmentsApi,
  type AttachmentsOptions,
  attachmentDetail,
  attachmentsPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts, wrappedChild } from "@ui-sdk/web";
import type {
  AttributeProperties,
  UiDetailedChangeEvent,
  UiElement,
  UiPartElement,
} from "@ui-sdk/web/events";

function text(attribute: string, content: string): HTMLSpanElement {
  const span = document.createElement("span");
  span.setAttribute(attribute, "");
  span.textContent = content;
  return span;
}

// Fills an item's content, keeping its preview while it stays and its remove and retry parts bound, since an upload
// changes the item on each step.
// A video shows its first frame: `#t` seeks past a black first frame, and `preload="metadata"` loads no more.
function fill(
  el: Element,
  item: AttachmentItem,
  preview: string | undefined,
  video: string | undefined,
): void {
  const src = video === undefined ? preview : `${video}#t=0.1`;
  const tag = video === undefined ? "img" : "video";
  const wrapper = video === undefined ? "kind-attachments-image" : "kind-attachments-video";
  let thumbnail = src === undefined ? undefined : (el.querySelector(`:scope > ${wrapper}`) ?? undefined);
  if (src !== undefined && thumbnail?.firstElementChild?.getAttribute("src") !== src) {
    thumbnail = document.createElement(wrapper);
    const visual = document.createElement(tag);
    if (visual instanceof HTMLVideoElement) {
      visual.muted = true;
      visual.playsInline = true;
      visual.preload = "metadata";
    }
    visual.setAttribute("src", src);
    thumbnail.append(visual);
  }
  let icon = el.querySelector(":scope > kind-attachments-icon");
  if (item.icon && !icon) {
    icon = document.createElement("kind-attachments-icon");
    icon.append(document.createElement("img"));
  }
  const image = icon?.firstElementChild;
  if (item.icon && image && image.getAttribute("src") !== item.icon) image.setAttribute("src", item.icon);
  const part = (tag: "kind-attachments-open" | "kind-attachments-remove" | "kind-attachments-retry") =>
    el.querySelector(`:scope > ${tag}`) ?? document.createElement(tag);
  el.replaceChildren(
    item.icon && icon ? icon : text("data-icon", ""),
    ...(thumbnail ? [thumbnail] : []),
    text("data-name", item.name),
    text("data-detail", attachmentDetail(item)),
    ...(item.onOpen ? [part("kind-attachments-open")] : []),
    part("kind-attachments-retry"),
    part("kind-attachments-remove"),
  );
}

/**
 * `<kind-attachments aria-label="Files">` renders a `kind-attachments-item` for each entry of its `items`
 * property, and keeps a removed one while it fades out. The `can-remove` attribute lets items be removed, each firing
 * `remove` with the item's id, and `can-retry` offers Retry on a failed upload, firing `retry`. Set the `focusFallback` property to name where focus goes when the last chip leaves.
 */
export function defineAttachments(): void {
  if (customElements.get("kind-attachments")) return;
  createParts(attachmentsPrimitive, {
    root: {
      tag: "kind-attachments",
      kinds: { canRemove: "boolean", canRetry: "boolean" },
      // The composer's own handlers, which offer removal and retry without the attributes.
      properties: ["removeHandler", "retryHandler"],
      // Without either, a callback is left out; with only the attribute, `@ui-sdk/web` fills it in with an event.
      options: (el) => {
        const { canRemove, removeHandler, canRetry, retryHandler } = el as KindAttachmentsElement;
        return {
          ...(removeHandler ? { onRemove: removeHandler } : canRemove ? {} : { onRemove: undefined }),
          ...(retryHandler ? { onRetry: retryHandler } : canRetry ? {} : { onRetry: undefined }),
        };
      },
      render: (el, instance) => {
        const api = instance.api as AttachmentsApi;
        const drawn = new WeakMap<
          Element,
          { item: AttachmentItem; preview: string | undefined; video: string | undefined }
        >();
        const draw = () => {
          const { rows } = instance.get();
          const ids = new Set(rows.map(({ item }) => item.id));
          // Dropped rows leave first, so placing the rest never moves (and blurs) a focused one.
          for (const child of [...el.children])
            if (!ids.has(child.getAttribute("value") ?? "")) child.remove();
          const existing = new Map([...el.children].map((child) => [child.getAttribute("value"), child]));
          rows.forEach(({ item }, index) => {
            let child = existing.get(item.id);
            if (!child) {
              child = document.createElement("kind-attachments-item");
              child.setAttribute("value", item.id);
            }
            const preview = api.previewOf(item);
            const video = api.videoOf(item);
            const last = drawn.get(child);
            if (last?.item !== item || last.preview !== preview || last.video !== video) {
              fill(child, item, preview, video);
              drawn.set(child, { item, preview, video });
            }
            if (el.children[index] !== child) el.insertBefore(child, el.children[index] ?? null);
          });
        };
        draw();
        return instance.subscribe(draw);
      },
    },
    item: "kind-attachments-item",
    image: { tag: "kind-attachments-image", target: wrappedChild("img"), display: "contents" },
    video: { tag: "kind-attachments-video", target: wrappedChild("video"), display: "contents" },
    icon: { tag: "kind-attachments-icon", target: wrappedChild("img"), display: "contents" },
    open: "kind-attachments-open",
    remove: "kind-attachments-remove",
    retry: "kind-attachments-retry",
  });
}

export type KindAttachmentsEvents = {
  remove: UiDetailedChangeEvent<string, Parameters<NonNullable<AttachmentsOptions["onRemove"]>>[1]>;
  retry: UiDetailedChangeEvent<string, Parameters<NonNullable<AttachmentsOptions["onRetry"]>>[1]>;
};

export interface KindAttachmentsElement
  extends UiElement<KindAttachmentsEvents>,
    AttributeProperties<typeof attachmentsPrimitive, "items"> {
  canRemove: boolean;
  canRetry: boolean;
  items?: AttachmentsOptions["items"];
  removeHandler?: AttachmentsOptions["onRemove"];
  retryHandler?: AttachmentsOptions["onRetry"];
  focusFallback?: AttachmentsOptions["focusFallback"];
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-attachments": KindAttachmentsElement;
    "kind-attachments-item": UiPartElement<typeof attachmentsPrimitive, "item", "value">;
    "kind-attachments-remove": HTMLElement;
    "kind-attachments-retry": HTMLElement;
  }
}
