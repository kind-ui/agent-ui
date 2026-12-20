/**
 * Reads text out loud. `speak` resolves once it has finished, or as soon as `signal` aborts, and rejects when it
 * can't read. Message never has one of its own: the host passes one, so it decides which voice reads, and where.
 */
export interface SpeechOutput {
  speak(text: string, signal: AbortSignal): Promise<void>;
}

export type SpeechSynthesisOptions = {
  /** The language read, like `"en-US"`. Defaults to the page's `lang`. */
  lang?: string;
};

// What `cancel` reports on the utterance it stopped, which is never a failure.
const STOPPED = new Set(["interrupted", "canceled"]);

// Chrome stops reading an utterance after about 15 seconds and refuses one past 32,767 characters, so the text is
// read a few sentences at a time, each piece at most this long.
const PIECE = 200;
const WORDS = new RegExp(`.{1,${PIECE}}(?:\\s+|$)|.{1,${PIECE}}`, "gs");

/** The text in pieces of whole sentences, or of words for a sentence longer than a piece. */
const pieces = (text: string): string[] => {
  const found: string[] = [];
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: "sentence" }).segment(text)) {
    for (const part of segment.length > PIECE ? (segment.match(WORDS) ?? []) : [segment]) {
      const last = found.at(-1);
      if (last !== undefined && last.length + part.length <= PIECE) found[found.length - 1] = last + part;
      else found.push(part);
    }
  }
  return found.filter((piece) => piece.trim());
};

/**
 * Speech output over the browser's speech synthesis (`speechSynthesis`), which reads with the system's voices.
 * Without it, `speak` rejects with an error whose message is `"unsupported"`.
 */
export const createSpeechSynthesis = ({ lang }: SpeechSynthesisOptions = {}): SpeechOutput => ({
  speak: (text, signal) =>
    new Promise((resolve, reject) => {
      const synthesis = globalThis.speechSynthesis;
      if (!synthesis || typeof SpeechSynthesisUtterance === "undefined")
        return reject(new Error("unsupported"));
      const utterances = pieces(text).map((piece) => {
        const utterance = new SpeechSynthesisUtterance(piece);
        utterance.lang = lang || document.documentElement.lang;
        utterance.onerror = (event) =>
          STOPPED.has(event.error) ? resolve() : reject(new Error(event.error));
        return utterance;
      });
      const last = utterances.at(-1);
      if (signal.aborted || !last) return resolve();
      last.onend = () => resolve();
      // The signal is Message's own, so nothing else listens to it.
      signal.onabort = () => {
        synthesis.cancel();
        resolve();
      };
      // One voice at a time: whatever another reader left speaking stops first.
      synthesis.cancel();
      for (const utterance of utterances) synthesis.speak(utterance);
    }),
});
