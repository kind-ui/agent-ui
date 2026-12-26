import { announce, type SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { createCopy } from "../clipboard.js";
import { definePrimitive } from "../define-primitive.js";
import {
  createFullScreen,
  FRAME_ZOOM,
  FULL_SCREEN_ACTIONS,
  type FullScreenApi,
  type FullScreenState,
  fullScreenRootAttrs,
  fullScreenSlots,
  fullScreenState,
  withFullScreen,
} from "../full-screen.js";
import {
  type FrameBlock,
  type FrameSource,
  frameBlock,
  type MountedFrame,
  mountFrame,
  type SandboxCsp,
  sameSource,
  webUrl,
} from "../sandbox.js";

/** A width the preview shows its page at: the panel's own, a tablet's or a phone's. */
export type PreviewViewport = "desktop" | "tablet" | "mobile";

/** Where a frame stands. A preview can't verify that a page loaded successfully. */
export type FramePhase = "empty" | "loading" | "ready" | "unconfirmed" | "error" | "blocked";

export type PreviewFrameOptions = {
  /**
   * A page to show, on another origin than this one: `http:` and `https:` only, and never this page's origin, where its
   * scripts could reach the page. It runs in its own origin, with Open in new tab and Copy URL.
   */
  src?: string;
  /**
   * HTML to show when there's no `src`, in an opaque origin: no cookies, storage or access to the page, and nothing
   * from the network unless `csp` allows it.
   */
  html?: string;
  /** What `html` may load from the network, which is nothing by default. */
  csp?: SandboxCsp;
  /**
   * Names the preview and its frame.
   * @default "Preview"
   */
  label?: string;
  /**
   * The width the page starts at.
   * @default "desktop"
   */
  defaultViewport?: PreviewViewport;
};

export type PreviewFrameState = FullScreenState & {
  /** The `label` option, else "Preview". */
  label: string;
  /** What the frame loads, `undefined` without `src` or `html`. */
  source: FrameSource | undefined;
  /** The `src` option, shown in the address and offered to open or copy unless it's refused. */
  url: string | undefined;
  /** `unconfirmed` means the browser hasn't reported a load; the frame remains available. */
  phase: Exclude<FramePhase, "error">;
  /** Text shown before a load is reported or when there is no embeddable source. */
  status: string;
  /** The width the page shows at. */
  viewport: PreviewViewport;
  /** Counts reloads; the frame loads its source again when it changes. */
  loads: number;
  /** Whether Copy URL just copied. */
  copied: boolean;
};

export type PreviewFrameApi = {
  /** Loads the page or HTML again. */
  reload: () => void;
  /** Shows the page at another width. Returns `false` for an unknown one. */
  setViewport: (viewport: PreviewViewport) => boolean;
  /** Copies the URL. Offered only while there's one that isn't refused. */
  readonly copy: (() => Promise<boolean>) | undefined;
} & FullScreenApi;

type ViewportProps = { value: PreviewViewport };

type Slot<
  Props extends object = BaseSlotProps,
  Public extends object = Record<never, never>,
> = SlotDefinition<PreviewFrameState, PreviewFrameApi, Props, Public>;

type PreviewFrameSlots = {
  root: Slot;
  surface: Slot;
  toolbar: Slot;
  address: Slot<BaseSlotProps, { text: string }>;
  viewport: Slot<ViewportProps & BaseSlotProps>;
  reload: Slot;
  open: Slot;
  copy: Slot;
  stage: Slot;
  view: Slot;
  status: Slot<BaseSlotProps, { text: string }>;
  "full-screen": Slot;
  "zoom-out": Slot;
  "zoom-reset": Slot;
  "zoom-in": Slot;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type PreviewFramePrimitive = ReturnType<
  typeof definePrimitive<PreviewFrameOptions, PreviewFrameState, PreviewFrameApi, PreviewFrameSlots>
>;

export const PREVIEW_VIEWPORTS: readonly { value: PreviewViewport; label: string }[] = [
  { value: "desktop", label: "Desktop" },
  { value: "tablet", label: "Tablet" },
  { value: "mobile", label: "Mobile" },
];

const LOAD_TIMEOUT_MS = 15_000;

const STATUS = {
  empty: "No preview to show",
  loading: "Loading preview",
  ready: "",
  unconfirmed: "Couldn't confirm that the preview loaded",
} as const;

const BLOCKS: Record<FrameBlock, string> = {
  scheme: "Only http and https pages can be shown here",
  "same-origin": "Pages from this site can't be shown in a preview",
};

const isViewport = (value: unknown): value is PreviewViewport =>
  PREVIEW_VIEWPORTS.some((viewport) => viewport.value === value);

const presentation = (options: PreviewFrameOptions) => {
  const src = options.src?.trim() || undefined;
  // Read against a stand-in origin, so the server never links a `javascript:` URL before the frame refuses it.
  const url = src && webUrl(src, "https://page.invalid") ? src : undefined;
  const source: FrameSource | undefined = src
    ? { kind: "url", url: src }
    : options.html?.trim()
      ? { kind: "html", html: options.html, csp: options.csp }
      : undefined;
  return { label: options.label || "Preview", source, url };
};

const phaseState = (phase: keyof typeof STATUS) => ({ phase, status: STATUS[phase] });

/**
 * A live page or generated HTML in a sandboxed frame, with a toolbar to reload it, open or copy its URL, show it
 * at a tablet's or a phone's width, and show it full screen and zoomed. The frame's sandbox and policy come from `mountFrame`.
 */
export const previewFramePrimitive: PreviewFramePrimitive = definePrimitive<
  PreviewFrameOptions,
  PreviewFrameState,
  PreviewFrameApi,
  PreviewFrameSlots
>({
  name: "kind-preview-frame",
  options: {
    src: "string",
    html: "string",
    csp: "value",
    label: "string",
    defaultViewport: "string",
  },
  state: (options) => {
    const preview = presentation(options);
    return {
      ...preview,
      ...phaseState(preview.source ? "loading" : "empty"),
      viewport: isViewport(options.defaultViewport) ? options.defaultViewport : "desktop",
      loads: 0,
      copied: false,
      ...fullScreenState(),
    };
  },
  sync: presentation,
  controlled: ["phase", "viewport"],
  api: (context) => {
    const { store } = context;
    const copy = createCopy(context);
    const copyUrl = () => copy(store.get().url ?? "");
    return withFullScreen(
      {
        reload: () => {
          if (store.get().source) store.set({ ...phaseState("loading"), loads: store.get().loads + 1 });
        },
        setViewport: (viewport) => {
          if (!isViewport(viewport)) return false;
          store.set({ viewport });
          return true;
        },
        get copy() {
          const { url, phase } = store.get();
          return url && phase !== "blocked" ? copyUrl : undefined;
        },
      },
      createFullScreen(store, FRAME_ZOOM, { snap: true }),
      store,
    ) as PreviewFrameApi;
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
      attrs: (state) => ({
        "aria-label": state.label,
        "data-preview-frame-part": "root",
        "data-state": state.phase,
        "data-viewport": state.viewport,
        ...fullScreenRootAttrs(state),
      }),
    }),
    ...fullScreenSlots<PreviewFrameState, PreviewFrameApi>(
      slot,
      (name) => ({ "data-preview-frame-part": name }),
      FRAME_ZOOM,
    ),
    toolbar: slot({
      attrs: () => ({ "data-preview-frame-part": "toolbar" }),
    }),
    address: slot<BaseSlotProps, { text: string }>({
      present: (state) => state.url !== undefined,
      state: (state) => ({ text: state.url ?? "" }),
      attrs: (state) => ({ "data-preview-frame-part": "address", title: state.url }),
    }),
    viewport: slot<ViewportProps & BaseSlotProps>({
      role: "button",
      focus: "native",
      props: { value: "string" },
      press: ({ api, props }) => api.setViewport(props.value),
      attrs: (state, { props }) => ({
        type: "button",
        "aria-label": PREVIEW_VIEWPORTS.find((viewport) => viewport.value === props.value)?.label,
        "aria-pressed": state.viewport === props.value ? "true" : "false",
        "data-preview-frame-part": "viewport",
        "data-viewport": props.value,
        "data-kind-icon-button": "",
        "data-kind-size": "sm",
      }),
    }),
    reload: slot({
      role: "button",
      focus: "native",
      press: ({ api }) => api.reload(),
      attrs: () => ({
        type: "button",
        "aria-label": "Reload",
        "data-preview-frame-part": "reload",
        "data-kind-icon-button": "",
        "data-kind-size": "sm",
      }),
    }),
    open: slot({
      focus: "native",
      present: (state) => state.url !== undefined && state.phase !== "blocked",
      attrs: (state) => ({
        href: state.url,
        target: "_blank",
        rel: "noopener noreferrer",
        "aria-label": "Open in new tab",
        "data-preview-frame-part": "open",
        "data-kind-icon-button": "",
        "data-kind-size": "sm",
      }),
    }),
    copy: slot({
      role: "button",
      focus: "native",
      present: (state) => state.url !== undefined && state.phase !== "blocked",
      press: ({ api }) => void api.copy?.(),
      attrs: (state) => ({
        type: "button",
        "aria-label": state.copied ? "Copied" : "Copy URL",
        "data-preview-frame-part": "copy",
        "data-copied": state.copied ? "" : undefined,
        "data-kind-icon-button": "",
        "data-kind-size": "sm",
      }),
    }),
    stage: slot({
      attrs: (state) => ({ "data-preview-frame-part": "stage", "data-viewport": state.viewport }),
    }),
    view: slot({
      attrs: (state) => ({
        "data-preview-frame-part": "view",
        "aria-busy": state.phase === "loading" ? "true" : undefined,
        hidden: state.phase === "blocked" || state.phase === "empty" ? "" : undefined,
      }),
      // Adds the frame on the client, so server markup loads nothing.
      bind: (el, { store }) => {
        const pageOrigin = el.ownerDocument.defaultView?.location.origin ?? "";
        let mounted: MountedFrame | undefined;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let shown: { source: FrameSource | undefined; loads: number } | undefined;

        const load = () => {
          const { source, loads, label } = store.get();
          if (mounted && mounted.frame.title !== label) mounted.frame.title = label;
          if (shown && sameSource(shown.source, source) && shown.loads === loads) return;
          shown = { source, loads };
          mounted?.destroy();
          mounted = undefined;
          clearTimeout(timer);
          const block = source?.kind === "url" ? frameBlock(source.url, pageOrigin) : undefined;
          if (!source) {
            store.set(phaseState("empty"));
            return;
          }
          if (block) {
            store.set({ phase: "blocked", status: BLOCKS[block] });
            announce(BLOCKS[block], { priority: "polite" });
            return;
          }
          store.set(phaseState("loading"));
          timer = setTimeout(() => {
            store.set(phaseState("unconfirmed"));
            announce(STATUS.unconfirmed, { priority: "polite" });
          }, LOAD_TIMEOUT_MS);
          mounted = mountFrame(el, source, label, {
            onLoad: () => {
              clearTimeout(timer);
              store.set(phaseState("ready"));
            },
          });
        };
        load();
        const unsubscribe = store.subscribe(load);
        return () => {
          unsubscribe();
          clearTimeout(timer);
          mounted?.destroy();
        };
      },
    }),
    status: slot<BaseSlotProps, { text: string }>({
      present: (state) => state.phase !== "ready",
      state: (state) => ({ text: state.status }),
      attrs: (state) => ({ "data-preview-frame-part": "status", "data-state": state.phase }),
    }),
  }),
  agent: {
    actions: ["reload", "setViewport", "copy", ...FULL_SCREEN_ACTIONS],
    items: () => PREVIEW_VIEWPORTS.map((viewport) => ({ ...viewport })),
    closed: true,
  },
});
