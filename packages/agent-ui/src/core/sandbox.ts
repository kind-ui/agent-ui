/**
 * Content a frame may reach beyond itself, in MCP Apps' `_meta.ui.csp` shape (spec 2026-01-26). Each entry is an
 * origin, like `https://cdn.example.com` or `https://*.example.com`; anything else is left out.
 */
export type SandboxCsp = {
  /** Origins for `fetch`, XHR and WebSockets (`connect-src`). */
  connectDomains?: string[];
  /** Origins for scripts, styles, images, fonts and media. */
  resourceDomains?: string[];
  /** Origins for nested frames (`frame-src`). */
  frameDomains?: string[];
  /** Origins for the document's `<base>` (`base-uri`). */
  baseUriDomains?: string[];
};

/** What a frame shows. */
export type FrameSource =
  /** A page on another origin, in its own origin. */
  | { kind: "url"; url: string }
  /** HTML in an opaque origin: no cookies, storage or access to the page. */
  | { kind: "html"; html: string; csp?: SandboxCsp | undefined }
  /** HTML through MCP Apps' sandbox proxy, a page the host serves on another origin. */
  | { kind: "proxy"; proxy: string; html: string; csp?: SandboxCsp | undefined };

/** A JSON-RPC 2.0 message, as MCP Apps sends them. */
export type JsonRpcMessage = {
  jsonrpc: "2.0";
  id?: string | number;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code: number; message: string };
};

export type FrameEvents = {
  /** The frame's first load. */
  onLoad?: () => void;
  /** HTML loaded something else; nothing is posted to it, or taken from it, after this. */
  onNavigate?: () => void;
  /** A message from the frame's own window and origin. */
  onMessage?: (message: JsonRpcMessage) => void;
};

export type MountedFrame = {
  /** The frame, which `destroy` removes. */
  frame: HTMLIFrameElement;
  /** Posts to the frame, unless it navigated away or was destroyed. */
  post: (message: JsonRpcMessage) => void;
  destroy: () => void;
};

/** Why a source can't be shown. */
export type FrameBlock = "scheme" | "same-origin";

// Never `allow-same-origin` beside `allow-scripts` for content on the page's origin, and never top navigation,
// modals or popups that escape the sandbox.
const SANDBOX: Record<FrameSource["kind"], string> = {
  url: "allow-scripts allow-same-origin allow-forms allow-popups",
  html: "allow-scripts allow-forms",
  // The proxy is on another origin by construction; the View inside it gets the proxy's own sandbox.
  proxy: "allow-scripts allow-same-origin",
};

const SANDBOX_PREFIX = "ui/notifications/sandbox-";

// Hosts often pass a new but equal `csp` on every render.
const same = (a: object | undefined, b: object | undefined) =>
  a === b || JSON.stringify(a) === JSON.stringify(b);

/** Whether two sources load the same thing, so a new but equal one doesn't load the frame again. */
export const sameSource = (a: FrameSource | undefined, b: FrameSource | undefined): boolean => {
  if (!a || !b || a.kind !== b.kind) return a === b;
  if (a.kind === "url") return a.url === (b as typeof a).url;
  if (a.html !== (b as typeof a).html || !same(a.csp, (b as typeof a).csp)) return false;
  return a.kind === "html" || a.proxy === (b as typeof a).proxy;
};

/**
 * Why a URL or proxy can't be framed, or `undefined` when it can: only `http:` and `https:`, and never the page's own
 * origin, where a script with `allow-same-origin` could reach the page.
 */
/** `url` read against `base`, when it's an `http:` or `https:` URL without credentials. */
export const webUrl = (url: string, base?: string): URL | undefined => {
  try {
    const parsed = new URL(url, base);
    const web = parsed.protocol === "https:" || parsed.protocol === "http:";
    return web && !parsed.username && !parsed.password ? parsed : undefined;
  } catch {
    return undefined;
  }
};

export const frameBlock = (url: string, pageOrigin: string): FrameBlock | undefined => {
  const parsed = webUrl(url, pageOrigin);
  if (!parsed) return "scheme";
  return parsed.origin === pageOrigin ? "same-origin" : undefined;
};

const isOrigin = (value: unknown, sockets: boolean): value is string => {
  if (typeof value !== "string" || /[\s;,'"`]/.test(value)) return false;
  if (!(sockets ? /^(?:https?|wss?):\/\//i : /^https?:\/\//i).test(value)) return false;
  try {
    const url = new URL(value.replace("://*.", "://wildcard."));
    return !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash;
  } catch {
    return false;
  }
};

const origins = (values: unknown, sockets = false): string[] =>
  Array.isArray(values) ? [...new Set(values.filter((value) => isOrigin(value, sockets)))] : [];

/** The Content Security Policy for framed HTML: MCP Apps' restrictive default plus the origins `csp` declares. */
export const sandboxPolicy = (csp: SandboxCsp | undefined): string => {
  const resources = origins(csp?.resourceDomains);
  const connect = origins(csp?.connectDomains, true);
  const frames = origins(csp?.frameDomains);
  const bases = origins(csp?.baseUriDomains);
  return [
    "default-src 'none'",
    ["script-src 'self' 'unsafe-inline'", ...resources].join(" "),
    ["style-src 'self' 'unsafe-inline'", ...resources].join(" "),
    ["img-src 'self' data:", ...resources].join(" "),
    ["font-src 'self'", ...resources].join(" "),
    ["media-src 'self' data:", ...resources].join(" "),
    connect.length ? ["connect-src", ...connect].join(" ") : "connect-src 'none'",
    frames.length ? ["frame-src", ...frames].join(" ") : "frame-src 'none'",
    bases.length ? ["base-uri", ...bases].join(" ") : "base-uri 'self'",
    "object-src 'none'",
    "form-action 'none'",
  ].join("; ");
};

/**
 * HTML behind `sandboxPolicy(csp)`: a doctype and the policy's `<meta>` ahead of everything it holds, so no comment
 * or markup of its own can push the policy out of `<head>`. The browser ignores the HTML's own doctype after ours.
 */
export const withPolicy = (html: string, csp: SandboxCsp | undefined): string =>
  `<!doctype html><meta http-equiv="Content-Security-Policy" content="${sandboxPolicy(csp)}">${html}`;

const isMessage = (data: unknown): data is JsonRpcMessage =>
  typeof data === "object" &&
  data !== null &&
  !Array.isArray(data) &&
  (data as { jsonrpc?: unknown }).jsonrpc === "2.0";

/**
 * Adds an `iframe` for `source` to `container`, with its sandbox and policy set before it loads, and carries messages
 * both ways (spec §2 exception "Sandboxed frames and their message bridge"). A message counts only when it comes from
 * the frame's own window with the origin its source gets: `"null"` for opaque HTML, the proxy's origin through a
 * proxy. HTML also gets the policy as the frame's `csp` attribute, so Chromium refuses to load a page that doesn't
 * accept it, and any load after the first means the frame navigated: nothing is posted to it or taken from it again.
 */
export function mountFrame(
  container: HTMLElement,
  source: FrameSource,
  title: string,
  events: FrameEvents,
): MountedFrame {
  const document = container.ownerDocument;
  const view = document.defaultView;
  const iframe = document.createElement("iframe");
  const proxy = source.kind === "proxy" ? new URL(source.proxy, document.baseURI) : undefined;
  const origin = proxy ? proxy.origin : "null";
  let loads = 0;
  let trusted = true;

  const send = (message: JsonRpcMessage) => iframe.contentWindow?.postMessage(message, proxy ? origin : "*");

  const onLoad = () => {
    loads += 1;
    if (loads === 1) events.onLoad?.();
    else if (source.kind !== "url" && trusted) {
      trusted = false;
      events.onNavigate?.();
    }
  };

  const onMessage = (event: MessageEvent) => {
    if (!trusted || source.kind === "url") return;
    if (event.source !== iframe.contentWindow || event.origin !== origin || !isMessage(event.data)) return;
    const { method } = event.data;
    if (source.kind === "proxy" && method === `${SANDBOX_PREFIX}proxy-ready`) {
      send({
        jsonrpc: "2.0",
        method: `${SANDBOX_PREFIX}resource-ready`,
        params: { html: withPolicy(source.html, source.csp), csp: source.csp },
      });
      return;
    }
    if (typeof method === "string" && method.startsWith(SANDBOX_PREFIX)) return;
    events.onMessage?.(event.data);
  };

  // Set before the frame joins the page, so its first and only expected load is the source's.
  iframe.title = title;
  iframe.setAttribute("sandbox", SANDBOX[source.kind]);
  iframe.referrerPolicy = "no-referrer";
  if (source.kind === "html") {
    iframe.setAttribute("csp", sandboxPolicy(source.csp));
    iframe.srcdoc = withPolicy(source.html, source.csp);
  } else iframe.src = source.kind === "url" ? source.url : (proxy as URL).href;
  iframe.addEventListener("load", onLoad);
  view?.addEventListener("message", onMessage);
  container.append(iframe);

  return {
    frame: iframe,
    post: (message) => {
      if (trusted) send(message);
    },
    destroy: () => {
      trusted = false;
      iframe.removeEventListener("load", onLoad);
      view?.removeEventListener("message", onMessage);
      iframe.remove();
    },
  };
}
