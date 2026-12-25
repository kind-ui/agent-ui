/**
 * Reads text out loud. `speak` resolves once it has finished, or as soon as `signal` aborts, and rejects when it
 * can't read. Message and Read Aloud never have one of their own: the host passes one, so it decides which voice
 * reads, and where. `pause`, `resume` and `setRate` are optional: Read Aloud offers Pause and a speed only with them.
 * A speed belongs to one reading: a `speak` without `rate` reads at 1, whatever another reader chose.
 */
export interface SpeechOutput {
  speak(text: string, signal: AbortSignal, options?: SpeechReadOptions): Promise<void>;
  /** Pauses what `speak` is reading. */
  pause?(): void;
  /** Goes on reading from where `pause` stopped. */
  resume?(): void;
  /** Changes the speed of what `speak` is reading, 1 being normal, at once or from the next sentence. */
  setRate?(rate: number): void;
}

export type SpeechReadOptions = {
  /** The speed this reading starts at, 1 being normal. */
  rate?: number;
};

// The reader speaking on the page: Message's Read aloud or a Read Aloud. Starting another stops it.
let speaking: (() => void) | undefined;

/**
 * Makes `stop` the page's one reader, stopping the one before. Returns a release, called once it stops by itself, so the
 * next reader doesn't stop it again.
 */
export const takeSpeech = (stop: () => void): (() => void) => {
  const previous = speaking;
  speaking = stop;
  if (previous !== stop) previous?.();
  return () => {
    if (speaking === stop) speaking = undefined;
  };
};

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
 * Without it, `speak` rejects with an error whose message is `"unsupported"`. The text is read a few sentences at a
 * time, so a new speed takes effect from the next of them.
 */
export const createSpeechSynthesis = ({ lang }: SpeechSynthesisOptions = {}): SpeechOutput => {
  let current: { rate: number } | undefined;
  return {
    speak: (text, signal, options) =>
      new Promise((resolve, reject) => {
        const synthesis = globalThis.speechSynthesis;
        if (!synthesis || typeof SpeechSynthesisUtterance === "undefined")
          return reject(new Error("unsupported"));
        // Chrome and Safari keep a pause through `cancel()`, which would leave every later reading silent.
        const silence = () => {
          synthesis.cancel();
          synthesis.resume();
        };
        const reading = { rate: options?.rate ?? 1 };
        current = reading;
        const queue = pieces(text);
        if (signal.aborted || !queue.length) return resolve();
        const next = () => {
          const piece = queue.shift();
          if (piece === undefined || signal.aborted) return resolve();
          const utterance = new SpeechSynthesisUtterance(piece);
          utterance.lang = lang || document.documentElement.lang;
          utterance.rate = reading.rate;
          utterance.onend = next;
          utterance.onerror = (event) =>
            STOPPED.has(event.error) ? resolve() : reject(new Error(event.error));
          synthesis.speak(utterance);
        };
        // The signal is the reader's own, so nothing else listens to it.
        signal.onabort = () => {
          silence();
          resolve();
        };
        // One voice at a time: whatever another reader left speaking stops first.
        silence();
        next();
      }),
    pause: () => globalThis.speechSynthesis?.pause(),
    resume: () => globalThis.speechSynthesis?.resume(),
    setRate: (value) => {
      if (current) current.rate = value;
    },
  };
};

/** What `createAudioSpeech` plays: audio bytes, a `Blob`, or a URL to it. */
export type SpeechAudio = Blob | ArrayBuffer | Uint8Array | string;

export type AudioSpeechOptions = {
  /** The audio's media type when `load` gives bytes, like `"audio/mpeg"`. */
  mediaType?: string;
};

/**
 * Speech output that plays audio the host makes, like a server voice: `load` turns the text into audio, given the
 * signal that aborts when reading stops. Pause, resume and a new speed take effect at once.
 */
export const createAudioSpeech = (
  load: (text: string, signal: AbortSignal) => Promise<SpeechAudio>,
  { mediaType }: AudioSpeechOptions = {},
): SpeechOutput => {
  let current: { rate: number } | undefined;
  let audio: HTMLAudioElement | undefined;
  return {
    speak: async (text, signal, options) => {
      const reading = { rate: options?.rate ?? 1 };
      current = reading;
      const source = await load(text, signal);
      if (signal.aborted) return;
      const url =
        typeof source === "string"
          ? source
          : URL.createObjectURL(
              source instanceof Blob
                ? source
                : new Blob([source as BlobPart], mediaType ? { type: mediaType } : {}),
            );
      const player = new Audio(url);
      audio = player;
      player.playbackRate = reading.rate;
      try {
        await new Promise<void>((resolve, reject) => {
          player.onended = () => resolve();
          player.onerror = () => reject(new Error("audio"));
          signal.onabort = () => {
            player.pause();
            resolve();
          };
          player.play().catch(reject);
        });
      } finally {
        if (audio === player) audio = undefined;
        if (url !== source) URL.revokeObjectURL(url);
      }
    },
    pause: () => audio?.pause(),
    resume: () => void audio?.play(),
    setRate: (value) => {
      if (current) current.rate = value;
      if (audio) audio.playbackRate = value;
    },
  };
};
