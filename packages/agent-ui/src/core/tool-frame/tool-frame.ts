import { type ActionDetails, announce, type SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import type { Approval, ToolCall } from "../../types/index.js";
import type { ConfirmationCallback, ConfirmationDecision } from "../confirmation/index.js";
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
import { memo } from "../memo.js";
import type { FramePhase } from "../preview-frame/index.js";
import {
  type FrameSource,
  frameBlock,
  type MountedFrame,
  mountFrame,
  type SandboxCsp,
  sameSource,
} from "../sandbox.js";
import { type AppHost, createAppHost, type FrameRequest, FrameRequestError } from "./app-host.js";

/** An MCP Apps view: one `contents` entry of a `ui://` resource's `resources/read` result. */
export type ToolFrameResource = {
  /** Starts with `ui://`. */
  uri: string;
  /** `text/html;profile=mcp-app`. */
  mimeType: string;
  /** The HTML, or `blob` holding it base64-encoded. */
  text?: string;
  blob?: string;
  _meta?: {
    ui?: {
      /** The origins the view may reach; nothing beyond itself by default. */
      csp?: SandboxCsp;
      /** Whether the view wants a border and background around it. */
      prefersBorder?: boolean;
    };
  };
};

/** A tool call the view asks for, once a person approved it. */
export type ToolFrameToolCall = { name: string; arguments: Record<string, unknown> };

export type ToolFrameOptions = {
  /** The view to show. */
  resource?: ToolFrameResource;
  /**
   * The tool call the view belongs to. Its input reaches the view as it streams and once it's whole, then its output,
   * or that it was cancelled or failed.
   */
  call?: ToolCall;
  /**
   * Names the app in its frame and in each request it makes.
   * @default the call's tool name, else "App"
   */
  label?: string;
  /**
   * MCP Apps' sandbox proxy: a page you serve on another origin that loads the view in a frame of its own. Without
   * one the view runs in an opaque origin, which keeps it from storage and cookies.
   */
  proxy?: string;
  /** The page's theme, which the view hears when it starts and whenever it changes. */
  theme?: "light" | "dark";
  /**
   * Called with a tool call the view asked for, once a person approved it. Return the tool's `CallToolResult`, or a
   * promise of it, which goes back to the view. Without it, the view can't call tools.
   */
  onToolCall?: ((call: ToolFrameToolCall, details: ActionDetails) => unknown) | undefined;
  /** Called with a message the view asked to send to the chat, once a person approved it. Without it, it can't. */
  onMessage?: ((text: string, details: ActionDetails) => unknown) | undefined;
};

/** The Confirmation the approval part renders, for the request the view is waiting on. */
export type ToolFrameApprovalState = {
  approval: Approval;
  label: string;
  approveLabel: string;
  onApprove: ConfirmationCallback;
  onDeny: ConfirmationCallback;
};

export type ToolFrameState = FullScreenState & {
  /** The `label`, else the call's tool name, else "App". */
  label: string;
  /** What the frame loads, `undefined` while there's no valid resource. */
  source: FrameSource | undefined;
  missingStatus: string;
  /** Whether the view is loading, running, failed to start or refused. */
  phase: Exclude<FramePhase, "empty" | "unconfirmed">;
  /** What the status part says while the view isn't running. */
  status: string;
  /** The height the view asked for, in pixels. */
  height: number | undefined;
  /** The resource's `prefersBorder`. */
  border: boolean | undefined;
  /** The request a person is deciding, or the last one decided. */
  approval: Approval | undefined;
  /** The Confirmation's question for it. */
  question: string;
  /** Approve's label for it: "Run", "Send" or "Open". */
  approveLabel: string;
  /** Counts reloads; the frame loads the view again when it changes. */
  loads: number;
};

export type ToolFrameApi = {
  /** Loads the view again. */
  reload: () => void;
  /** Internal: the Confirmation's props, the same object while they hold. */
  approvalState: (state: ToolFrameState) => ToolFrameApprovalState | undefined;
  /** Internal: starts the host side of a freshly loaded view. Called by the frame slot. */
  connect: (post: (message: Parameters<AppHost["receive"]>[0]) => void) => AppHost;
  /** Internal: the view navigated away or the frame left the page. */
  disconnect: (reason: "navigated" | "unmounted") => void;
} & FullScreenApi;

type Slot<Public extends object = Record<never, never>> = SlotDefinition<
  ToolFrameState,
  ToolFrameApi,
  BaseSlotProps,
  Public
>;

type ToolFrameSlots = {
  root: Slot;
  surface: Slot;
  toolbar: Slot;
  "full-screen": Slot;
  "zoom-out": Slot;
  "zoom-reset": Slot;
  "zoom-in": Slot;
  view: Slot;
  status: Slot<{ text: string }>;
  reload: Slot;
  approval: Slot<Partial<ToolFrameApprovalState>>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ToolFramePrimitive = ReturnType<
  typeof definePrimitive<ToolFrameOptions, ToolFrameState, ToolFrameApi, ToolFrameSlots>
>;

const START_TIMEOUT_MS = 10_000;
const MIME_TYPE = "text/html;profile=mcp-app";
// A request that comes right after another is decided can't be approved for this long, so a second press meant for
// the first doesn't approve the one the view lined up behind it.
const SETTLE_MS = 500;
const MAX_WAITING = 10;

const STATUS = {
  loading: "Loading app",
  ready: "",
  error: "The app didn't start",
  missing: "No app to show",
  resource: "This isn't an MCP Apps view",
  proxy: "The sandbox proxy must be on another origin",
  navigated: "The app left its view",
} as const;

/** What the view asks a person for: a request to carry out, or to show it over the whole window. */
type Asked = FrameRequest | { kind: "display" };

const APPROVE_LABELS: Record<Asked["kind"], string> = {
  tool: "Run",
  message: "Send",
  link: "Open",
  display: "Show",
};

let requests = 0;

const decode = (blob: string): string | undefined => {
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(blob), (char) => char.charCodeAt(0)));
  } catch {
    return undefined;
  }
};

/** The HTML of a valid `ui://` resource, else `undefined`. */
const viewHtml = (resource: ToolFrameResource | undefined): string | undefined => {
  if (!resource?.uri?.startsWith("ui://")) return undefined;
  if (resource.mimeType?.replace(/\s/g, "").toLowerCase() !== MIME_TYPE) return undefined;
  if (typeof resource.text === "string") return resource.text;
  return typeof resource.blob === "string" ? decode(resource.blob) : undefined;
};

const sourceOf = (options: ToolFrameOptions): FrameSource | undefined => {
  const html = viewHtml(options.resource);
  if (html === undefined) return undefined;
  const csp = options.resource?._meta?.ui?.csp;
  return options.proxy ? { kind: "proxy", proxy: options.proxy, html, csp } : { kind: "html", html, csp };
};

const presentation = (options: ToolFrameOptions) => ({
  label: options.label || options.call?.name || "App",
  source: sourceOf(options),
  missingStatus: options.resource ? STATUS.resource : STATUS.missing,
  border: options.resource?._meta?.ui?.prefersBorder,
});

// Invisible, bidirectional and control characters show as escapes, so the words a person approves are the ones sent.
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0]/gu;

const shown = (text: string) =>
  text.replace(INVISIBLE, (char) => `\\u{${char.codePointAt(0)?.toString(16)}}`).replace(/`/g, "'");

/** The Confirmation's question for a request, in full, its values as code. */
const questionOf = (label: string, request: Asked): string => {
  if (request.kind === "display") return `Allow ${label} to show full screen?`;
  if (request.kind === "tool") {
    const args = JSON.stringify(request.arguments);
    return `Allow ${label} to run \`${shown(request.name)}\`${args === "{}" ? "" : ` with \`${shown(args)}\``}?`;
  }
  return request.kind === "message"
    ? `Allow ${label} to send “${shown(request.text)}”?`
    : `Allow ${label} to open \`${shown(request.url)}\`?`;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const textResult = (text: string, isError?: boolean) => ({
  content: [{ type: "text", text }],
  ...(isError && { isError }),
});

/** A tool's output as the `CallToolResult` the view expects: as is when it's one already. */
const toolResult = (value: unknown) =>
  isRecord(value) && Array.isArray(value.content)
    ? value
    : {
        ...textResult(typeof value === "string" ? value : (JSON.stringify(value) ?? "")),
        ...(isRecord(value) && { structuredContent: value }),
      };

/**
 * An MCP Apps view for a tool call (MCP Apps 2026-01-26), sandboxed by `mountFrame`: it hears the call's input and
 * result, grows to the height it reports, can be shown full screen and zoomed, and asks a person through a Confirmation before it calls a tool, sends a
 * message or opens a link.
 */
export const toolFramePrimitive: ToolFramePrimitive = definePrimitive<
  ToolFrameOptions,
  ToolFrameState,
  ToolFrameApi,
  ToolFrameSlots
>({
  name: "kind-tool-frame",
  options: {
    resource: "value",
    call: "value",
    label: "string",
    proxy: "string",
    theme: "string",
    onToolCall: "action",
    onMessage: "action",
  },
  state: (options) => {
    const app = presentation(options);
    return {
      ...app,
      phase: app.source ? "loading" : "blocked",
      status: app.source ? STATUS.loading : app.missingStatus,
      height: undefined,
      approval: undefined,
      question: "",
      approveLabel: "",
      loads: 0,
      ...fullScreenState(),
    };
  },
  sync: presentation,
  controlled: ["phase"],
  api: (context) => {
    const { store } = context;
    type Waiting = { request: Asked; resolve: (details: ActionDetails | undefined) => void };
    let queue: Waiting[] = [];
    let deciding: Waiting | undefined;
    let host: AppHost | undefined;
    let sent: { partial?: string; input?: boolean; done?: boolean; theme?: string | undefined } = {};
    let settlesAt = 0;
    const fullScreen = createFullScreen(store, FRAME_ZOOM, { snap: true });
    let shownMode: "inline" | "fullscreen" = "inline";
    // Whether the view's own request put it full screen, and whether a person has since said no to that, by denying
    // it or by putting the view back: a view that asks again is refused until it's loaded again.
    let byView = false;
    let refused = false;
    let collapsing = false;
    const modeOf = () => (store.get().expanded ? "fullscreen" : "inline");
    // The view hears every change of display mode, whoever made it.
    store.subscribe(() => {
      const mode = modeOf();
      if (mode === shownMode) return;
      shownMode = mode;
      if (mode === "inline" && byView && !collapsing) refused = true;
      if (mode === "inline") byView = false;
      host?.notify("ui/notifications/host-context-changed", { displayMode: mode });
    });
    const displayMode = async (mode: unknown): Promise<"inline" | "fullscreen"> => {
      if (mode === "inline") {
        collapsing = true;
        fullScreen.collapse();
        collapsing = false;
      } else if (mode === "fullscreen" && !store.get().expanded && !refused && fullScreen.bound()) {
        if (queue.length >= MAX_WAITING) return modeOf();
        const asking = host;
        const details = await ask({ kind: "display" });
        // The view that asked went away meanwhile; the next one starts unrefused.
        if (host !== asking) return "inline";
        if (!details) refused = true;
        else if (fullScreen.expand()) byView = true;
      }
      return modeOf();
    };

    const next = (afterDecision: boolean) => {
      deciding = queue.shift();
      if (!deciding) return;
      settlesAt = afterDecision ? Date.now() + SETTLE_MS : 0;
      requests += 1;
      store.set({
        approval: { approvalId: `tool-frame-${requests}`, generation: 0, state: "requested" },
        question: questionOf(store.get().label, deciding.request),
        approveLabel: APPROVE_LABELS[deciding.request.kind],
      });
    };

    const ask = (request: Asked) =>
      new Promise<ActionDetails | undefined>((resolve) => {
        queue.push({ request, resolve });
        if (!deciding) next(false);
      });

    const decide = (approved: boolean) => (decision: ConfirmationDecision, details: ActionDetails) => {
      const { approval } = store.get();
      if (!deciding || !approval || decision.approvalId !== approval.approvalId) return;
      // Rejected, so the Confirmation offers its choices again.
      if (approved && Date.now() < settlesAt) return Promise.reject(new Error("Approved too soon"));
      const { resolve } = deciding;
      deciding = undefined;
      store.set({ approval: { ...approval, state: "responded", decision: { approved } } });
      resolve(approved ? details : undefined);
      next(true);
    };
    const approve = decide(true);
    const deny = decide(false);

    // Every request still waiting is denied, and the Confirmation goes with the view it asked for.
    const dropRequests = () => {
      const waiting = deciding ? [deciding, ...queue] : queue;
      deciding = undefined;
      queue = [];
      for (const each of waiting) each.resolve(undefined);
      store.set({ approval: undefined });
    };

    const handle = async (request: FrameRequest) => {
      if (queue.length >= MAX_WAITING) throw new FrameRequestError(-32000, "Too many requests waiting");
      const details = await ask(request);
      if (!details) throw new FrameRequestError(-32000, "Denied by the user");
      const { onToolCall, onMessage } = context.options();
      if (request.kind === "tool") {
        return toolResult(await onToolCall?.({ name: request.name, arguments: request.arguments }, details));
      }
      if (request.kind === "message") {
        await onMessage?.(request.text, details);
        return {};
      }
      // A new tab with no way back to this page, which the view's sandbox can't open itself.
      window.open(request.url, "_blank", "noopener,noreferrer");
      return {};
    };

    // Tells the view about the call: its input while it streams and once whole, then its result or cancellation.
    const deliver = () => {
      if (!host?.initialized) return;
      const { call, theme } = context.options();
      if (theme !== sent.theme) {
        sent.theme = theme;
        host.notify("ui/notifications/host-context-changed", { theme });
      }
      if (!call) return;
      const args = isRecord(call.input.value) ? call.input.value : {};
      if (call.input.state === "streaming") {
        const partial = JSON.stringify(args);
        if (partial !== sent.partial) host.notify("ui/notifications/tool-input-partial", { arguments: args });
        sent.partial = partial;
        return;
      }
      if (!sent.input) {
        host.notify("ui/notifications/tool-input", { arguments: args });
        sent.input = true;
      }
      if (sent.done) return;
      if (call.outcome === "cancelled" || call.outcome === "denied") {
        host.notify("ui/notifications/tool-cancelled", {
          reason: call.outcome === "denied" ? "Denied" : "Cancelled",
        });
      } else if (call.outcome === "error") {
        const text = typeof call.output?.value === "string" ? call.output.value : "The tool failed";
        host.notify("ui/notifications/tool-result", textResult(text, true));
      } else if (call.output?.state === "available") {
        host.notify("ui/notifications/tool-result", toolResult(call.output.value));
      } else return;
      sent.done = true;
    };
    context.onOptions(deliver);

    const approvalState = memo(
      (
        approval: Approval | undefined,
        question: string,
        approveLabel: string,
      ): ToolFrameApprovalState | undefined =>
        approval && { approval, label: question, approveLabel, onApprove: approve, onDeny: deny },
    );

    return withFullScreen(
      {
        reload: () => {
          if (store.get().source)
            store.set({ phase: "loading", status: STATUS.loading, loads: store.get().loads + 1 });
        },
        approvalState: (state) => approvalState(state.approval, state.question, state.approveLabel),
        connect: (post) => {
          dropRequests();
          sent = {};
          refused = false;
          host = createAppHost({
            post,
            capabilities: () => {
              const { onToolCall, onMessage } = context.options();
              return { tools: onToolCall !== undefined, messages: onMessage !== undefined };
            },
            hostContext: () => {
              sent.theme = context.options().theme;
              return {
                ...(sent.theme && { theme: sent.theme }),
                displayMode: shownMode,
                availableDisplayModes: fullScreen.bound() ? ["inline", "fullscreen"] : ["inline"],
                platform: "web",
              };
            },
            handle,
            onInitialized: () => {
              store.set({ phase: "ready", status: STATUS.ready });
              deliver();
            },
            onSize: (height) => store.set({ height }),
            displayMode,
          });
          return host;
        },
        disconnect: (reason) => {
          host?.teardown(reason === "unmounted" ? "The view was closed" : "The view navigated away");
          host = undefined;
          dropRequests();
          if (reason === "navigated") {
            store.set({ phase: "blocked", status: STATUS.navigated });
            announce(STATUS.navigated, { priority: "polite" });
          }
        },
      },
      fullScreen,
      store,
      (state) => state.source !== undefined,
    ) as ToolFrameApi;
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
      attrs: (state) => ({
        "aria-label": state.label,
        "aria-busy": state.phase === "loading" ? "true" : undefined,
        "data-tool-frame-part": "root",
        "data-state": state.phase,
        "data-border": state.border === false ? "none" : undefined,
        ...fullScreenRootAttrs(state),
      }),
    }),
    ...fullScreenSlots<ToolFrameState, ToolFrameApi>(
      slot,
      (name) => ({ "data-tool-frame-part": name }),
      FRAME_ZOOM,
      (state) => state.source !== undefined,
    ),
    toolbar: slot({
      present: (state) => state.source !== undefined,
      attrs: () => ({ "data-tool-frame-part": "toolbar" }),
    }),
    view: slot({
      attrs: (state) => ({
        style: state.height === undefined || state.expanded ? undefined : `height: ${state.height}px`,
        "data-tool-frame-part": "view",
        hidden: state.phase === "blocked" ? "" : undefined,
      }),
      // Adds the frame on the client, so server markup loads nothing.
      bind: (el, { store, api }) => {
        const pageOrigin = el.ownerDocument.defaultView?.location.origin ?? "";
        let mounted: MountedFrame | undefined;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let shown: { source: FrameSource | undefined; loads: number } | undefined;

        const unmount = (reason: "navigated" | "unmounted") => {
          clearTimeout(timer);
          if (!mounted) return;
          api.disconnect(reason);
          mounted.destroy();
          mounted = undefined;
        };

        const load = () => {
          const { source, loads, label, missingStatus, status } = store.get();
          if (mounted && mounted.frame.title !== label) mounted.frame.title = label;
          if (
            shown &&
            sameSource(shown.source, source) &&
            shown.loads === loads &&
            (source || status === missingStatus)
          )
            return;
          shown = { source, loads };
          unmount("unmounted");
          if (!source) {
            store.set({ phase: "blocked", status: missingStatus });
            if (status !== missingStatus) announce(missingStatus, { priority: "polite" });
            return;
          }
          if (source.kind === "proxy" && frameBlock(source.proxy, pageOrigin)) {
            store.set({ phase: "blocked", status: STATUS.proxy });
            announce(STATUS.proxy, { priority: "polite" });
            return;
          }
          store.set({ phase: "loading", status: STATUS.loading, height: undefined });
          timer = setTimeout(() => {
            store.set({ phase: "error", status: STATUS.error });
            announce(STATUS.error, { priority: "polite" });
          }, START_TIMEOUT_MS);
          // Each view's host posts only to its own frame, so a reply to a view that's gone never reaches the next.
          let frame: MountedFrame | undefined;
          const host = api.connect((message) => frame?.post(message));
          frame = mountFrame(el, source, label, {
            onNavigate: () => unmount("navigated"),
            onMessage: (message) => {
              host.receive(message);
              if (host.initialized) clearTimeout(timer);
            },
          });
          mounted = frame;
        };
        load();
        const unsubscribe = store.subscribe(load);
        return () => {
          unsubscribe();
          unmount("unmounted");
        };
      },
    }),
    status: slot<BaseSlotProps, { text: string }>({
      present: (state) => state.phase !== "ready",
      state: (state) => ({ text: state.status }),
      attrs: (state) => ({ "data-tool-frame-part": "status", "data-state": state.phase }),
    }),
    reload: slot({
      role: "button",
      focus: "native",
      present: (state) => state.phase === "error" || state.status === STATUS.navigated,
      press: ({ api }) => api.reload(),
      attrs: () => ({
        type: "button",
        "data-tool-frame-part": "reload",
        "data-kind-button": "",
        "data-kind-size": "sm",
      }),
    }),
    approval: slot<BaseSlotProps, Partial<ToolFrameApprovalState>>({
      present: (state) => state.approval !== undefined,
      state: (state, { api }) => api.approvalState(state) ?? {},
      attrs: () => ({ "data-tool-frame-part": "approval" }),
    }),
  }),
  agent: { actions: ["reload", ...FULL_SCREEN_ACTIONS] },
});
