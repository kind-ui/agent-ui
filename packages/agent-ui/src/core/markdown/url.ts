import { sanitizeUri } from "micromark-util-sanitize-uri";

const safeProtocol = /^(https?|mailto)$/i;

// micromark's own check: relative URLs pass, any other scheme must be allowed. Returns null for an unsafe URL.
export function sanitizeUrl(url: string): string | null {
  return sanitizeUri(url, safeProtocol) === "" ? null : url;
}
