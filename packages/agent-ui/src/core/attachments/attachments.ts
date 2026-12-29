import {
  type ChangeDetails,
  createFocusRecovery,
  createRovingFocus,
  css,
  dispatch,
  type Part,
  type SlotDefinition,
} from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { definePrimitive } from "../define-primitive.js";
import { fileExtension, fileKind, fileSize } from "../file-info.js";
import { bindLeavingRow, createRowSlide, dropRow, type LeavingRow, leavingRows } from "../leaving.js";
import { enter, type MotionMode } from "../motion/index.js";

/**
 * One attachment. `file` or `url` gives an image its preview; `error` shows in place of its size, and `progress`
 * while it uploads.
 */
export type AttachmentItem = {
  id: string;
  name: string;
  /** In bytes. */
  size?: number;
  mediaType?: string;
  url?: string;
  file?: File;
  /** Detail text to show instead of the type and size, when there is no error or upload progress. */
  status?: string;
  /** Image URL for a decorative icon in place of the default icon or thumbnail. */
  icon?: string;
  /** Opens this attachment. Without it the chip is not actionable. */
  onOpen?: (id: string, details: ChangeDetails<"open-press" | "imperative">) => void;
  /** From 0 to 100 while the file uploads. */
  progress?: number;
  /** `"upload"` marks an upload that failed, which `onRetry` can start again. */
  error?: "type" | "size" | "upload";
  /** Set false to hide Remove on this item even when the list supports removal. */
  removable?: boolean;
  /** Set false to hide Retry on this item even when the list supports retrying. */
  retryable?: boolean;
};

export const ATTACHMENT_ERRORS = {
  type: "File type not accepted",
  size: "File is too large",
  upload: "Upload failed",
} as const;

/** What a chip says under the name: its error, how far it has uploaded, else its type and size, like "PDF · 482 kB". */
export const attachmentDetail = (item: AttachmentItem): string =>
  item.error
    ? ATTACHMENT_ERRORS[item.error]
    : item.progress !== undefined
      ? `Uploading ${Math.round(item.progress)}%`
      : (item.status ??
        [fileExtension(item.name).toUpperCase(), item.size === undefined ? "" : fileSize(item.size)]
          .filter(Boolean)
          .join(" · "));

export type AttachmentsOptions = {
  /**
   * The chips, in order, keyed by `id`.
   * @default []
   */
  items?: readonly AttachmentItem[];
  /** Called with an item's `id` when someone removes it. While it's set, chips can be removed. */
  onRemove?: (id: string, details: ChangeDetails<"remove-press" | "imperative">) => void;
  /** Called with an item's `id` when someone retries its failed upload. While it's set, those chips offer Retry. */
  onRetry?: (id: string, details: ChangeDetails<"retry-press" | "imperative">) => void;
  /**
   * Where focus goes when a focused chip leaves and no chip is left to take it, like the composer's editor. Without
   * it, focus is lost.
   */
  focusFallback?: () => HTMLElement | null | undefined;
  /**
   * `"auto"` follows `prefers-reduced-motion`.
   * @default "auto"
   */
  motion?: MotionMode;
};

export type AttachmentsState = {
  items: readonly AttachmentItem[];
  /** The chips to render: every item, plus each removed one while it fades out. */
  rows: LeavingRow<AttachmentItem>[];
  /** The item holding the list's Tab stop. */
  focused: string | null;
  /** Whether `onRemove` is set. */
  canRemove: boolean;
  /** Whether `onRetry` is set. */
  canRetry: boolean;
  motion: MotionMode;
  /** Object URLs for image and video files, by item id, made once each item binds. */
  previews: Readonly<Record<string, string>>;
};

type ItemProps = { value: string };

/** What the root hands its render function: the chips to render, each removed one included while it fades out. */
export type AttachmentsRootState = { rows: LeavingRow<AttachmentItem>[] };

export type AttachmentState = {
  item: AttachmentItem | undefined;
  /** An image's preview URL. */
  preview: string | undefined;
  /** A video's URL, whose first frame the chip shows in place of an icon. */
  video: string | undefined;
  /** The error, else the size, for people. */
  detail: string;
};

export type AttachmentsApi = {
  /** The host's items, for the agent's item list. */
  getItems: () => readonly AttachmentItem[];
  /** Removes an item by its `id`, through `onRemove`. Offered only while `onRemove` is set. */
  readonly remove: ((id: string, event?: Event) => void) | undefined;
  /**
   * Retries a failed upload by its item's `id`, through `onRetry`. Offered only while one has failed. An item retried
   * takes no second request until the host changes its `error` or `progress`.
   */
  readonly retry: ((id: string, event?: Event) => void) | undefined;
  /** Opens a chip by its id, if the item defines `onOpen`. */
  readonly openAttachment: ((id: string, event?: Event) => boolean) | undefined;
  roving: ReturnType<typeof createRovingFocus<AttachmentsState, ItemProps>>;
  recovery: ReturnType<typeof createFocusRecovery<ItemProps>>;
  /** A host `url`, else the object URL made for an image file once its item bound. */
  previewOf: (item: AttachmentItem) => string | undefined;
  /** A video's host `url`, else the object URL made for its file once its item bound. */
  videoOf: (item: AttachmentItem) => string | undefined;
  /** Makes an image or video file's object URL in the browser, so the server and hydration render the icon. */
  bindPreview: (id: string) => void;
  /** Plays an item's entrance when it's added, joins it to focus, and plays its exit once it's removed. */
  bindItem: (el: HTMLElement, part: Part<AttachmentsState, AttachmentsApi, ItemProps>) => () => void;
  /** Moves the chips after a removed one into its place. */
  bindRoot: (el: HTMLElement) => () => void;
};

type AttachmentsSlot<Props extends object, Public extends object = Record<never, never>> = SlotDefinition<
  AttachmentsState,
  AttachmentsApi,
  Props,
  Public
>;

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type AttachmentsPrimitive = ReturnType<
  typeof definePrimitive<
    AttachmentsOptions,
    AttachmentsState,
    AttachmentsApi,
    {
      root: AttachmentsSlot<BaseSlotProps, AttachmentsRootState>;
      item: AttachmentsSlot<ItemProps & BaseSlotProps, AttachmentState>;
      image: AttachmentsSlot<BaseSlotProps>;
      video: AttachmentsSlot<BaseSlotProps>;
      icon: AttachmentsSlot<BaseSlotProps>;
      open: AttachmentsSlot<ItemProps & BaseSlotProps>;
      remove: AttachmentsSlot<ItemProps & BaseSlotProps>;
      retry: AttachmentsSlot<ItemProps & BaseSlotProps>;
    }
  >
>;

const NO_ITEMS: readonly AttachmentItem[] = [];

const presentation = (options: AttachmentsOptions) => ({
  items: options.items ?? NO_ITEMS,
  canRemove: options.onRemove !== undefined,
  canRetry: options.onRetry !== undefined,
  motion: options.motion ?? "auto",
});

const isImage = (item: AttachmentItem) => item.mediaType?.startsWith("image/") ?? false;
const isVideo = (item: AttachmentItem) => item.mediaType?.startsWith("video/") ?? false;

const hideThumbnail = ({ currentTarget }: Event) =>
  (currentTarget as HTMLElement).removeAttribute("data-preview-ready");

function showImage(el: HTMLElement) {
  const image = el as HTMLImageElement;
  image.toggleAttribute("data-preview-ready", image.complete && image.naturalWidth > 0);
}

function showVideo(el: HTMLElement) {
  const video = el as HTMLVideoElement;
  video.toggleAttribute("data-preview-ready", video.readyState >= 2 && video.videoWidth > 0);
}

const rowOf = (state: AttachmentsState, id: string) => state.rows.find((row) => row.item.id === id);
const openableItem = (state: AttachmentsState, id: string) =>
  state.items.find((item) => item.id === id && item.onOpen);

const removable = (item: AttachmentItem) => item.removable !== false;
const retryable = (item: AttachmentItem) => item.error === "upload" && item.retryable !== false;
const canRemoveItem = (state: AttachmentsState, id: string) =>
  state.canRemove && state.items.some((item) => item.id === id && removable(item));
const canRetryItem = (state: AttachmentsState, id: string) =>
  state.canRetry && state.items.some((item) => item.id === id && retryable(item));

export const attachmentsPrimitive: AttachmentsPrimitive = definePrimitive({
  name: "kind-attachments",
  options: {
    items: "value",
    onRemove: "callback",
    onRetry: "callback",
    focusFallback: "value",
    motion: "string",
  },
  state: (options: AttachmentsOptions): AttachmentsState => ({
    ...presentation(options),
    rows: (options.items ?? NO_ITEMS).map((item) => ({ item, leaving: false })),
    focused: null,
    previews: {},
  }),
  sync: presentation,
  controlled: ["items"],
  api: (context): AttachmentsApi => {
    const { store } = context;
    // Recovery runs after the removed item has left `roving.items()`, so keep the order from before.
    let current: string[] = [];
    let previous: string[] = [];
    const roving = createRovingFocus<AttachmentsState, ItemProps>(context, {
      slot: "item",
      key: "focused",
      orientation: () => "horizontal",
      onItemsChange: () => {
        previous = current;
        current = roving.items().map((item) => item.key);
      },
    });
    const recovery = createFocusRecovery<ItemProps>({
      fallback: (lost) => {
        const order = current.includes(lost.key) ? current : previous;
        const index = order.indexOf(lost.key);
        const items = roving.items();
        const at = (key: string | undefined) => items.find((item) => item.key === key);
        return (at(order[index + 1]) ?? at(order[index - 1]))?.el ?? context.options().focusFallback?.();
      },
    });

    const made = new Map<string, { file: File; url: string }>();
    const revokeGone = (items: readonly AttachmentItem[]) => {
      const gone = [...made].filter(
        ([id, { file }]) => !items.some((item) => item.id === id && item.file === file),
      );
      for (const [id, { url }] of gone) {
        URL.revokeObjectURL(url);
        made.delete(id);
      }
      return gone.map(([id]) => id);
    };
    // Ids whose chip has entered, forgotten once it's dropped, so an item added again enters again.
    const mounted = new Set(store.get().items.map((item) => item.id));
    const elements = new Map<string, HTMLElement>();
    const slide = createRowSlide(elements, () => store.get().motion);

    // A leaving chip keeps its preview until it's dropped. One with no element to play its exit is dropped at once.
    const setRows = (next: LeavingRow<AttachmentItem>[]) => {
      const rows = next.filter((row) => !row.leaving || elements.has(row.item.id));
      slide.measure(store.get().rows, rows);
      for (const id of mounted) if (!rows.some((row) => row.item.id === id)) mounted.delete(id);
      const gone = revokeGone(rows.map((row) => row.item));
      if (gone.length === 0) return store.set({ rows });
      const previews = { ...store.get().previews };
      for (const id of gone) delete previews[id];
      store.set({ rows, previews });
    };
    // As Uploader's: an item asked to retry takes no second request until the host changes its error or progress.
    const requested = new Map<string, string>();
    const uploadOf = (item: AttachmentItem | undefined) => `${item?.error}:${item?.progress}`;
    let lastItems = store.get().items;
    context.onOptions((options) => {
      const items = options.items ?? NO_ITEMS;
      if (items === lastItems) return;
      lastItems = items;
      for (const [id, upload] of requested) {
        if (uploadOf(items.find((item) => item.id === id)) !== upload) requested.delete(id);
      }
      setRows(leavingRows(store.get().rows, items, options.motion));
    });
    context.onDestroy(() => void revokeGone(NO_ITEMS));

    const remove = (id: string, event?: Event) => {
      if (!canRemoveItem(store.get(), id)) return;
      dispatch(context, "onRemove", id, event ? { reason: "remove-press", event } : { reason: "imperative" });
    };

    const retry = (id: string, event?: Event) => {
      if (!canRetryItem(store.get(), id) || requested.has(id)) return;
      requested.set(id, uploadOf(store.get().items.find((item) => item.id === id)));
      dispatch(context, "onRetry", id, event ? { reason: "retry-press", event } : { reason: "imperative" });
    };

    const openAttachment = (id: string, event?: Event) => {
      const onOpen = openableItem(store.get(), id)?.onOpen;
      if (!onOpen) return false;
      return !dispatch(
        { options: () => ({ onOpen }) },
        "onOpen",
        id,
        event ? { reason: "open-press", event } : { reason: "imperative" },
      );
    };

    return {
      getItems: () => store.get().items,
      get remove() {
        const state = store.get();
        return state.canRemove && state.items.some(removable) ? remove : undefined;
      },
      get retry() {
        const state = store.get();
        return state.canRetry && state.items.some(retryable) ? retry : undefined;
      },
      get openAttachment() {
        return store.get().items.some((item) => item.onOpen) ? openAttachment : undefined;
      },
      roving,
      recovery,
      previewOf: (item) =>
        !item.icon && isImage(item) ? (item.url ?? store.get().previews[item.id]) : undefined,
      videoOf: (item) =>
        !item.icon && isVideo(item) ? (item.url ?? store.get().previews[item.id]) : undefined,
      bindPreview: (id) => {
        const item = store.get().items.find((entry) => entry.id === id);
        if (
          !item?.file ||
          item.url !== undefined ||
          !(isImage(item) || isVideo(item)) ||
          made.get(id)?.file === item.file
        )
          return;
        const url = URL.createObjectURL(item.file);
        made.set(id, { file: item.file, url });
        store.set({ previews: { ...store.get().previews, [id]: url } });
      },
      bindItem: (el, part) => {
        const id = part.props.value;
        const motion = () => ({ motion: store.get().motion });
        elements.set(id, el);
        if (!mounted.has(id)) {
          mounted.add(id);
          void enter(el, "fade-up", motion());
        }
        const unbind = bindLeavingRow(el, {
          store,
          isLeaving: () => rowOf(store.get(), id)?.leaving ?? false,
          motion,
          join: () => {
            const unbindFocus = roving.bind(el, part);
            const unbindRecovery = recovery.bind(el, part);
            return () => {
              unbindFocus();
              unbindRecovery();
            };
          },
          drop: () => setRows(dropRow(store.get().rows, id)),
        });
        return () => {
          unbind();
          if (elements.get(id) !== el) return;
          elements.delete(id);
          if (rowOf(store.get(), id)?.leaving) setRows(store.get().rows);
        };
      },
      bindRoot: (el) => slide.bind(el),
    };
  },
  slots: (slot) => ({
    root: slot<BaseSlotProps, AttachmentsRootState>({
      role: "list",
      attrs: (state) => ({ "data-motion": state.motion }),
      state: (state) => ({ rows: state.rows }),
      bind: (el, { api }) => api.bindRoot(el),
    }),
    item: slot<ItemProps, AttachmentState>({
      role: "listitem",
      props: { value: "string" },
      focus: "roving",
      attrs: (state, part) => {
        const { api } = part;
        const row = rowOf(state, part.props.value);
        const item = row?.item;
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-hidden": row?.leaving ? "true" : undefined,
          "data-leaving": row?.leaving ? "" : undefined,
          "data-error": item?.error,
          "data-uploading": item?.progress === undefined ? undefined : "",
          // The bar along the chip's foot.
          style: css({
            "--kind-attachment-progress": item?.progress === undefined ? undefined : `${item.progress}%`,
          }),
          "data-image":
            item && !item.icon && (isImage(item) || (isVideo(item) && api.videoOf(item))) ? "" : undefined,
          "data-file-kind": item && fileKind(item.name, item.mediaType),
          "aria-keyshortcuts":
            [
              canRemoveItem(state, part.props.value) && "Delete",
              (canRetryItem(state, part.props.value) || openableItem(state, part.props.value)) && "Enter",
            ]
              .filter(Boolean)
              .join(" ") || undefined,
        };
      },
      state: (state, { props, api }) => {
        const item = rowOf(state, props.value)?.item;
        return {
          item,
          preview: item && !item.icon ? api.previewOf(item) : undefined,
          video: item && !item.icon ? api.videoOf(item) : undefined,
          detail: item ? attachmentDetail(item) : "",
        };
      },
      on: {
        keydown: (event, { el, api, props, store }) => {
          const key = event as KeyboardEvent;
          const state = store.get();
          if ((key.key === "Delete" || key.key === "Backspace") && canRemoveItem(state, props.value)) {
            key.preventDefault();
            api.remove?.(props.value, key);
          } else if (key.key === "Enter" && key.target === el && canRetryItem(state, props.value)) {
            key.preventDefault();
            api.retry?.(props.value, key);
          } else if (key.key === "Enter" && key.target === el && openableItem(state, props.value)) {
            key.preventDefault();
            api.openAttachment?.(props.value, key);
          } else if (el) {
            api.roving.keydown(key, el);
          }
        },
      },
      bind: (el, part) => {
        part.api.bindPreview(part.props.value);
        return part.api.bindItem(el, part);
      },
    }),
    image: slot({
      attrs: () => ({ "data-preview": "", alt: "" }),
      bind: showImage,
      on: { load: (event) => showImage(event.currentTarget as HTMLElement), error: hideThumbnail },
    }),
    video: slot({
      attrs: () => ({ "data-preview": "", "aria-hidden": "true" }),
      bind: showVideo,
      on: {
        loadeddata: (event) => showVideo(event.currentTarget as HTMLElement),
        emptied: hideThumbnail,
        error: hideThumbnail,
      },
    }),
    icon: slot({
      attrs: () => ({ "data-attachment-icon": "", alt: "" }),
    }),
    open: slot<ItemProps>({
      props: { value: { kind: "string", from: "item" } },
      role: "button",
      focus: { none: "The chip takes focus and handles Enter." },
      present: (state, { props }) => !!openableItem(state, props.value),
      press: ({ api, props }, event) => api.openAttachment?.(props.value, event),
      attrs: (state, { props }) => ({ "aria-label": `Open ${rowOf(state, props.value)?.item.name ?? ""}` }),
    }),
    // Pointer only, like Token Input's remove part: keyboard users press Delete on the item.
    remove: slot<ItemProps>({
      props: { value: { kind: "string", from: "item" } },
      present: (state, { props }) => {
        const row = rowOf(state, props.value);
        return state.canRemove && !!row && removable(row.item);
      },
      press: ({ api, props }, event) => api.remove?.(props.value, event),
      attrs: () => ({ "aria-hidden": "true" }),
    }),
    // Pointer only too: keyboard users press Enter on the item.
    retry: slot<ItemProps>({
      props: { value: { kind: "string", from: "item" } },
      present: (state, { props }) => canRetryItem(state, props.value),
      press: ({ api, props }, event) => api.retry?.(props.value, event),
      attrs: () => ({ "aria-hidden": "true" }),
    }),
  }),
  agent: {
    actions: ["remove", "retry", "openAttachment"],
    // `act` resolves a file's name or id against these, and refuses any other (`closed`). Without them the bridge
    // read the host's items as `{ value, label }` and threw on every step that named a component by its label.
    closed: true,
    items: (api: AttachmentsApi) => api.getItems().map(({ id, name }) => ({ value: id, label: name })),
  },
});
