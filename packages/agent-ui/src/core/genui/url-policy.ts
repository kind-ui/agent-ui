// A2UI's URL security policy (`specification/proposals/url_security_policy.md`, spec §2 "A2UI surface URL policy"):
// the baseline every policy runs, the permissive and allowlist policies, and the redacted form a report carries.
// An allowed URL is returned exactly as written.

/** Where a URL is used: loaded as media, opened by a person, or embedded as a page. */
export type UrlContext = "media" | "navigation" | "embed";

type UrlOptIns = {
  /** `data:` media types allowed as media beyond `image/*` (except SVG), `audio/*` and `video/*`. */
  allowedMediaDataTypes?: readonly string[];
  /** Contexts that take relative URLs. */
  allowRelative?: readonly Exclude<UrlContext, "embed">[];
};

/**
 * Which URLs a surface loads, opens or embeds, after A2UI's baseline: `permissive` takes every URL the baseline
 * does, `allowlist` only the hosts it lists for each context (none for a context it leaves out).
 */
export type UrlPolicy =
  | ({ type: "permissive" } & UrlOptIns)
  | ({
      type: "allowlist";
      media?: readonly string[];
      navigation?: readonly string[];
      embed?: readonly string[];
      /** Contexts that also take `http:` URLs on their hosts. */
      allowHttp?: readonly UrlContext[];
      /** Changes an allowed URL, for example to a proxy; `null` blocks it. The baseline checks the result again. */
      rewrite?: Partial<Record<UrlContext, (url: string) => string | null>>;
    } & UrlOptIns);

/** Checks a URL in a context: the URL to use, or `undefined` when it's blocked. */
export type UrlCheck = (url: string, context: UrlContext) => string | undefined;

const CONTEXTS: readonly UrlContext[] = ["media", "navigation", "embed"];
const SCHEME = /^([A-Za-z][A-Za-z0-9+.-]*):/;
// Controls (C0, DEL, C1), White_Space and format characters anywhere hide a scheme or change a host, and browsers
// read a backslash as a slash.
// biome-ignore lint/suspicious/noControlCharactersInRegex: finding control characters is the point.
const UNSAFE = /[\u0000-\u001F\u007F-\u009F\s\p{Cf}\\]/u;
// biome-ignore lint/suspicious/noControlCharactersInRegex: finding control characters is the point.
const FORBIDDEN_HOST = /[\u0000-\u0020#%/:<>?@[\\\]^|\u007F]/;
const MEDIA_TYPE = /^[!$%&'*+.^_`|~0-9A-Za-z-]+\/[!$%&'*+.^_`|~0-9A-Za-z-]+$/;
const NUMERIC_LABEL = /^(?:\d+|0x[0-9a-f]*)$/i;
const DEFAULT_PORT: Record<string, string> = { http: "80", https: "443" };

type Host = { kind: "name" | "ip4" | "ip6"; host: string };

const decoded = (text: string): string | undefined => {
  if (/%(?![0-9A-Fa-f]{2})/.test(text)) return undefined;
  try {
    return decodeURIComponent(text);
  } catch {
    return undefined;
  }
};

const isIpv4 = (host: string) =>
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/.test(host);

/** An IPv6 literal in WHATWG's compressed form, or `undefined` when it isn't one. */
const ipv6 = (literal: string): string | undefined => {
  if (!/^\[[0-9A-Fa-f:.]+\]$/.test(literal)) return undefined;
  try {
    return new URL(`http://${literal}/`).hostname;
  } catch {
    return undefined;
  }
};

/** A host as the allowlist compares it: decoded, lowercase, one trailing dot dropped. */
function parseHost(raw: string): Host | undefined {
  if (raw.startsWith("[")) {
    const host = ipv6(raw);
    return host ? { kind: "ip6", host } : undefined;
  }
  const text = decoded(raw);
  if (text === undefined || FORBIDDEN_HOST.test(text) || /[^\x20-\x7E]/.test(text)) return undefined;
  const host = (text.endsWith(".") ? text.slice(0, -1) : text).toLowerCase();
  const labels = host.split(".");
  if (host === "" || labels.includes("")) return undefined;
  if (NUMERIC_LABEL.test(labels.at(-1) as string)) return isIpv4(host) ? { kind: "ip4", host } : undefined;
  return { kind: "name", host };
}

const validPort = (port: string) => /^(?:0|[1-9]\d{0,4})$/.test(port) && Number(port) <= 65535;

type Authority = { scheme: string; host: Host; port: string | undefined };

/** An `http(s)` URL's scheme, host and port, or `undefined` when the baseline blocks its authority. */
function authority(url: string, scheme: string): Authority | undefined {
  const rest = url.slice(scheme.length + 1);
  if (!rest.startsWith("//")) return undefined;
  const end = rest.slice(2).search(/[/?#]/);
  const text = end === -1 ? rest.slice(2) : rest.slice(2, end + 2);
  if (text === "" || text.includes("@")) return undefined;
  const bracket = text.startsWith("[") ? text.indexOf("]") : -1;
  const colon = text.indexOf(":", bracket + 1);
  const hostText = colon === -1 ? text : text.slice(0, colon);
  const port = colon === -1 ? undefined : text.slice(colon + 1);
  if (port !== undefined && !validPort(port)) return undefined;
  const host = parseHost(hostText);
  return host && { scheme: scheme.toLowerCase(), host, port };
}

/** The media type of a `data:` URL the baseline can read, lowercase. */
function dataType(url: string): string | undefined {
  const body = url.slice(5);
  const comma = body.indexOf(",");
  const hash = body.indexOf("#");
  if (comma === -1 || (hash !== -1 && hash < comma)) return undefined;
  const semicolon = body.indexOf(";");
  const type = body.slice(0, semicolon === -1 ? comma : Math.min(comma, semicolon));
  return MEDIA_TYPE.test(type) ? type.toLowerCase() : undefined;
}

type Optins = { mediaTypes: ReadonlySet<string>; relative: ReadonlySet<UrlContext> };

type Allowed = { kind: "relative" } | { kind: "hostless" } | ({ kind: "http" } & Authority);

/** What a URL is when the baseline lets it through in `context`, else `undefined`. */
function baseline(url: string, context: UrlContext, optins: Optins): Allowed | undefined {
  if (url === "" || UNSAFE.test(url) || url.startsWith("//")) return undefined;
  const scheme = SCHEME.exec(url)?.[1];
  if (scheme === undefined) {
    const allowed = context === "media" || (context === "navigation" && optins.relative.has(context));
    return allowed ? { kind: "relative" } : undefined;
  }
  const name = scheme.toLowerCase();
  if (name === "http" || name === "https") {
    const parsed = authority(url, scheme);
    return parsed && { kind: "http", ...parsed };
  }
  if (name === "data" && context === "media") {
    const type = dataType(url);
    if (!type) return undefined;
    const top = type.slice(0, type.indexOf("/"));
    const passive = type !== "image/svg+xml" && (top === "image" || top === "audio" || top === "video");
    return passive || optins.mediaTypes.has(type) ? { kind: "hostless" } : undefined;
  }
  if ((name === "mailto" || name === "tel") && context === "navigation") return { kind: "hostless" };
  return undefined;
}

type Entry = { wildcard: boolean; kind: Host["kind"]; host: string; port: string | undefined };

/** An allowlist entry. Throws when it can never match a URL the baseline allows. */
function parseEntry(entry: string): Entry {
  const fail = () => new TypeError(`A2UI URL policy: "${entry}" isn't a host the allowlist can match`);
  if (/[^\u0021-\u007E]|[/@%]/.test(entry) || entry.startsWith(".")) throw fail();
  const wildcard = entry.startsWith("*.");
  const text = wildcard ? entry.slice(2) : entry;
  const bracket = text.startsWith("[") ? text.indexOf("]") : -1;
  const colon = text.indexOf(":", bracket + 1);
  const hostText = colon === -1 ? text : text.slice(0, colon);
  const port = colon === -1 ? undefined : text.slice(colon + 1);
  if (port !== undefined && !validPort(port)) throw fail();
  if (hostText.includes("*") || hostText.endsWith(".")) throw fail();
  const host = parseHost(hostText);
  if (!host) throw fail();
  if (wildcard && (host.kind !== "name" || !host.host.includes("."))) throw fail();
  return { wildcard, kind: host.kind, host: host.host, port };
}

const matches = (entry: Entry, url: Authority) => {
  if (entry.port !== undefined && entry.port !== (url.port ?? DEFAULT_PORT[url.scheme])) return false;
  if (entry.kind !== url.host.kind) return false;
  return entry.wildcard ? url.host.host.endsWith(`.${entry.host}`) : url.host.host === entry.host;
};

function optinsOf(policy: UrlPolicy): Optins {
  const relative = new Set<UrlContext>(policy.allowRelative ?? []);
  if (relative.has("embed")) throw new TypeError("A2UI URL policy: embeds never take relative URLs");
  const mediaTypes = new Set<string>();
  for (const type of policy.allowedMediaDataTypes ?? []) {
    if (!MEDIA_TYPE.test(type)) throw new TypeError(`A2UI URL policy: "${type}" isn't a media type`);
    mediaTypes.add(type.toLowerCase());
  }
  return { mediaTypes, relative };
}

const NO_OPTINS: Optins = { mediaTypes: new Set(), relative: new Set() };

/**
 * The surface's default: A2UI's permissive policy narrowed to `https:` media and no embeds, so an agent's URL can't
 * load over plain HTTP or put another page in the surface unless the host says so.
 */
const defaultCheck: UrlCheck = (url, context) => {
  if (context === "embed") return undefined;
  const allowed = baseline(url, context, NO_OPTINS);
  if (!allowed || (context === "media" && allowed.kind === "http" && allowed.scheme !== "https"))
    return undefined;
  return url;
};

/**
 * Builds a policy's check. Throws a `TypeError` for a policy that would widen the baseline, or an allowlist entry
 * that can never match, as A2UI's policies do when they're created.
 */
export function createUrlCheck(policy: UrlPolicy | undefined): UrlCheck {
  if (!policy) return defaultCheck;
  const optins = optinsOf(policy);
  if (policy.type === "permissive")
    return (url, context) => (baseline(url, context, optins) ? url : undefined);
  if (policy.type !== "allowlist") throw new TypeError("A2UI URL policy: type is permissive or allowlist");
  const lists = new Map(CONTEXTS.map((context) => [context, (policy[context] ?? []).map(parseEntry)]));
  const allowHttp = new Set(policy.allowHttp ?? []);
  return (url, context) => {
    const allowed = baseline(url, context, optins);
    if (!allowed) return undefined;
    if (allowed.kind === "relative" && !optins.relative.has(context)) return undefined;
    if (allowed.kind === "http") {
      if (allowed.scheme === "http" && !allowHttp.has(context)) return undefined;
      if (!lists.get(context)?.some((entry) => matches(entry, allowed))) return undefined;
    }
    const rewrite = policy.rewrite?.[context];
    if (!rewrite) return url;
    let next: unknown;
    try {
      next = rewrite(url);
    } catch {
      return undefined;
    }
    if (typeof next !== "string") return undefined;
    return next === url || baseline(next, context, optins) ? next : undefined;
  };
}

const KNOWN_SCHEMES = new Set(["javascript", "vbscript", "file", "blob", "ftp", "mailto", "tel"]);

/** What a `URL_BLOCKED` report says about a URL: its scheme, and a normalized host for an `http(s)` URL. */
export function redactUrl(url: string): string {
  const scheme = SCHEME.exec(url)?.[1]?.toLowerCase();
  if (scheme === undefined) return "relative";
  if (scheme === "http" || scheme === "https") {
    const parsed = UNSAFE.test(url) ? undefined : authority(url, scheme);
    if (!parsed) return `${scheme}:`;
    const port = parsed.port === undefined || parsed.port === DEFAULT_PORT[scheme] ? "" : `:${parsed.port}`;
    return `${scheme}://${parsed.host.host}${port}`;
  }
  if (scheme === "data") {
    const type = UNSAFE.test(url) ? undefined : dataType(url);
    return type ? `data:${type}` : "data:";
  }
  return KNOWN_SCHEMES.has(scheme) ? `${scheme}:` : "other:";
}
