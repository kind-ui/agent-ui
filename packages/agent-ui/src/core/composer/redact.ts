import { creator as aws } from "@secretlint/secretlint-rule-aws";
import { creator as github } from "@secretlint/secretlint-rule-github";
import { creator as privateKey } from "@secretlint/secretlint-rule-privatekey";
import type { SecretLintRuleContext } from "@secretlint/types";
import type { TokenCodec, TokenInputValue } from "@ui-sdk/core/token-input";

type PasteResult = {
  parts: TokenInputValue;
  outcome?: "redacted" | "oversized" | "failed";
};

const chip = () => ({ type: "redacted", value: "secret", label: "Secret redacted" });
const unsupported = (): never => {
  throw new Error("Clipboard secret rules must report character ranges");
};

function ranges(content: string) {
  const found: Array<readonly [number, number]> = [];
  const context: SecretLintRuleContext = {
    sharedOptions: {},
    createTranslator: () => (messageId, data) => ({ messageId: String(messageId), message: "", data }),
    report: ({ range, message }) => {
      if (message.messageId === "AWSSecretAccessKey") {
        // The rule starts its range at the assignment, not the captured value.
        const key: unknown = message.data?.KEY;
        if (typeof key !== "string" || key.length !== range[1] - range[0]) return unsupported();
        const start = content.indexOf(key, range[0]);
        if (start < 0) unsupported();
        found.push([range[0], start + key.length]);
      } else {
        found.push(range);
      }
    },
    ignore: unsupported,
  };
  for (const rule of [aws, github, privateKey]) {
    const result = rule.create(context, {}).file?.({
      content,
      contentType: "text",
      ext: "",
      hasBOM: false,
      filePath: undefined,
      physicalFilePath: undefined,
      getFilePath: () => undefined,
      getPhysicalFilePath: () => undefined,
      locationToRange: unsupported,
      rangeToLocation: unsupported,
      positionToIndex: unsupported,
      indexToPosition: unsupported,
    });
    if (result) unsupported();
  }
  return found.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
}

/** Redacts before decoded clipboard text reaches the editor or undo history. */
export function redactPaste(text: string, decode?: TokenCodec["parse"]): PasteResult {
  if (text.length > 256 * 1024) {
    return { parts: [{ ...chip(), label: "Paste too large to scan" }], outcome: "oversized" };
  }
  try {
    const parts: TokenInputValue = [];
    let redacted = false;
    let offset = 0;
    const append = (plain: string) => {
      if (!plain) return;
      for (const part of decode ? decode(plain) : [plain]) {
        if (typeof part !== "string" && (ranges(part.label).length || ranges(part.value).length)) {
          parts.push(chip());
          redacted = true;
        } else parts.push(part);
      }
    };
    for (const [start, end] of ranges(text)) {
      if (end <= offset) continue;
      if (start >= offset) {
        append(text.slice(offset, start));
        parts.push(chip());
        redacted = true;
      }
      offset = end;
    }
    append(text.slice(offset));
    return redacted ? { parts, outcome: "redacted" } : { parts };
  } catch {
    return { parts: [{ ...chip(), label: "Paste could not be scanned" }], outcome: "failed" };
  }
}

const messages = {
  redacted: "Secret redacted from paste",
  oversized: "Paste too large to scan, text not inserted",
  failed: "Paste could not be scanned",
};

/** Redacts pasted text and announces what happened to it. */
export function scanPaste(
  text: string,
  announce: (message: string) => void,
  decode?: TokenCodec["parse"],
): TokenInputValue {
  if (!text) return [];
  const { parts, outcome } = redactPaste(text, decode);
  if (outcome) announce(messages[outcome]);
  return parts;
}
