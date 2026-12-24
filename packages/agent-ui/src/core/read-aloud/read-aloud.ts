import {
  announce,
  type ChangeDetails,
  createChange,
  createFocusRecovery,
  type SlotDefinition,
} from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { definePrimitive } from "../define-primitive.js";
import type { MotionMode } from "../motion/index.js";
import { type SpeechOutput, takeSpeech } from "../speech.js";

/** Whether it's reading: not at all, out loud, or held by Pause. */
export type ReadAloudPhase = "idle" | "reading" | "paused";

/** `"speed-press"`: a person pressed the speed. `"imperative"`: an `api` call, like an agent's `setRate`. */
export type ReadAloudRateChangeReason = "speed-press" | "imperative";

export type ReadAloudOptions = {
  /** The text to read. */
  text?: string;
  /**
   * What reads it: `createSpeechSynthesis()` for the browser's voices, or `createAudioSpeech(load)` for audio the
   * host makes, like a server voice. Pause shows only when it can pause and resume, and the speed only when it can
   * change speed.
   */
  speech?: SpeechOutput;
  /**
   * The speeds the speed button steps through, 1 being normal.
   * @default [1, 1.25, 1.5, 2]
   */
  rates?: number[];
  /** The reading speed. Passing it controls it. */
  rate?: number;
  /**
   * The reading speed at first, when `rate` isn't passed.
   * @default 1
   */
  defaultRate?: number;
  /** Called when the speed changes, with what caused it. */
  onRateChange?: (rate: number, details: ChangeDetails<ReadAloudRateChangeReason>) => void;
  /**
   * Names the button and the group for assistive technology and agents.
   * @default "Read aloud"
   */
  label?: string;
  /**
   * The controls slide in at full motion, fade in under reduced motion, and appear at once with `"none"`. `"auto"`
   * follows `prefers-reduced-motion`.
   * @default "auto"
   */
  motion?: MotionMode;
};

export type ReadAloudState = {
  phase: ReadAloudPhase;
  rate: number;
  rates: number[];
  /** The `label`, else "Read aloud". */
  label: string;
  motion: MotionMode;
  /** Whether there's text and a `speech` to read it. */
  canRead: boolean;
  /** Whether `speech` can pause and resume. */
  canPause: boolean;
  /** Whether `speech` can change speed. */
  canRate: boolean;
};

export type ReadAloudApi = {
  /** Reads `text` from the start. Offered while it can read and isn't reading. */
  readonly read: (() => boolean) | undefined;
  /** Stops reading. Offered while it reads or is paused. */
  readonly stop: (() => boolean) | undefined;
  /** Pauses. Offered while it reads and `speech` can pause. */
  readonly pause: (() => boolean) | undefined;
  /** Goes on from where Pause stopped. Offered while paused. */
  readonly resume: (() => boolean) | undefined;
  /** Reads at this speed, one of `rates`. Offered while `speech` can change speed. */
  readonly setRate: ((rate: number) => boolean) | undefined;
  /** The reading speed. */
  getRate: () => number;
  /** Reads at this speed, as a web element's `rate` property does. Returns `false` when the owner refuses it. */
  changeRate: (rate: number) => boolean;
  /** Reads, or stops reading. What the button does. */
  toggle: (event?: Event) => void;
  /** Pauses, or goes on. What Pause does. */
  togglePause: () => void;
  /** Moves to the next of `rates`, after the last the first. What the speed button does. */
  nextRate: (event?: Event) => void;
  /** The speed as words, like "1.5×". */
  rateText: (rate: number) => string;
  recovery: ReturnType<typeof createFocusRecovery>;
};

type Slot<Public extends object = Record<never, never>> = SlotDefinition<
  ReadAloudState,
  ReadAloudApi,
  BaseSlotProps,
  Public
>;

type ReadAloudSlots = {
  root: Slot;
  toggle: Slot<{ label: string; reading: boolean }>;
  bar: Slot;
  pause: Slot<{ label: string; paused: boolean }>;
  speed: Slot<{ text: string; rate: number }>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ReadAloudPrimitive = ReturnType<
  typeof definePrimitive<ReadAloudOptions, ReadAloudState, ReadAloudApi, ReadAloudSlots>
>;

const RATES = [1, 1.25, 1.5, 2];

const ratesOf = (rates: number[] | undefined) => {
  const valid = (rates ?? []).filter((rate) => Number.isFinite(rate) && rate > 0);
  return valid.length ? valid : RATES;
};

const presentation = (options: ReadAloudOptions) => {
  const { speech } = options;
  return {
    rates: ratesOf(options.rates),
    label: options.label || "Read aloud",
    motion: options.motion ?? "auto",
    canRead: speech !== undefined && !!options.text?.trim(),
    canPause: typeof speech?.pause === "function" && typeof speech.resume === "function",
    canRate: typeof speech?.setRate === "function",
  };
};

const rateText = (rate: number) => `${rate}×`;

/**
 * A Read aloud button and, while it reads, a bar with Pause and the speed. It reads through the host's `speech`, so
 * the host picks the voice: the browser's, or audio its server makes. One reader speaks on the page at a time, Message's
 * Read aloud included.
 */
export const readAloudPrimitive: ReadAloudPrimitive = definePrimitive<
  ReadAloudOptions,
  ReadAloudState,
  ReadAloudApi,
  ReadAloudSlots
>({
  name: "kind-read-aloud",
  options: {
    text: "string",
    speech: "value",
    rates: "value",
    rate: "number",
    defaultRate: "number",
    onRateChange: "callback",
    label: "string",
    motion: "string",
  },
  state: (options) => ({
    ...presentation(options),
    phase: "idle",
    rate: options.rate ?? options.defaultRate ?? 1,
  }),
  sync: (options) => ({
    ...presentation(options),
    ...(options.rate === undefined ? {} : { rate: options.rate }),
  }),
  controlled: ["rate", "phase"],
  api: (context) => {
    const { store } = context;
    const change = createChange(context);
    let reading: AbortController | undefined;
    let readingText = "";
    let release = () => {};

    const stop = () => {
      if (!reading) return false;
      reading.abort();
      reading = undefined;
      release();
      store.set({ phase: "idle" });
      return true;
    };
    const read = () => {
      const { speech, text } = context.options();
      if (!speech || !text?.trim() || reading) return false;
      release = takeSpeech(stop);
      const controller = new AbortController();
      reading = controller;
      readingText = text;
      speech.setRate?.(store.get().rate);
      store.set({ phase: "reading" });
      new Promise<void>((resolve) => resolve(speech.speak(text, controller.signal))).then(
        () => {
          if (reading === controller) stop();
        },
        () => {
          if (reading !== controller) return;
          stop();
          announce("Couldn't read aloud", { priority: "polite" });
        },
      );
      return true;
    };
    const pause = () => {
      if (store.get().phase !== "reading") return false;
      context.options().speech?.pause?.();
      store.set({ phase: "paused" });
      return true;
    };
    const resume = () => {
      if (store.get().phase !== "paused") return false;
      context.options().speech?.resume?.();
      store.set({ phase: "reading" });
      return true;
    };
    const setRate = (rate: number, event?: Event) => {
      if (!store.get().rates.includes(rate)) return false;
      if (rate === store.get().rate) return true;
      return change("rate", rate, event ? { reason: "speed-press", event } : { reason: "imperative" });
    };

    // A speed the owner takes reaches the voice at once, whoever changed it.
    let rate = store.get().rate;
    store.subscribe(() => {
      const next = store.get().rate;
      if (next === rate) return;
      rate = next;
      if (reading) context.options().speech?.setRate?.(next);
    });
    context.onOptions((options) => {
      // New text, or no voice, ends what it was reading.
      if (reading && (!options.speech || options.text !== readingText)) stop();
    });
    context.onDestroy(() => {
      reading?.abort();
      release();
    });

    return {
      get read() {
        const { canRead, phase } = store.get();
        return canRead && phase === "idle" ? read : undefined;
      },
      get stop() {
        return store.get().phase === "idle" ? undefined : stop;
      },
      get pause() {
        const { canPause, phase } = store.get();
        return canPause && phase === "reading" ? pause : undefined;
      },
      get resume() {
        return store.get().phase === "paused" ? resume : undefined;
      },
      get setRate() {
        return store.get().canRate ? (rate: number) => setRate(rate) : undefined;
      },
      getRate: () => store.get().rate,
      changeRate: (rate) => setRate(rate),
      toggle: () => {
        if (!stop()) read();
      },
      togglePause: () => {
        if (!pause()) resume();
      },
      nextRate: (event) => {
        const { rates, rate } = store.get();
        const next = rates[(rates.indexOf(rate) + 1) % rates.length];
        if (next !== undefined) setRate(next, event);
      },
      rateText,
      // The bar leaves when reading ends, so focus inside it moves to the button.
      recovery: createFocusRecovery({ fallback: () => context.element("toggle") ?? null }),
    };
  },
  slots: (slot) => {
    return {
      // A group named by the label, since the agent bridge names a component by its root.
      root: slot({
        role: "group",
        attrs: (state) => ({
          "aria-label": state.label,
          "data-read-aloud-part": "root",
          "data-phase": state.phase,
          "data-motion": state.motion,
        }),
      }),
      toggle: slot<BaseSlotProps, { label: string; reading: boolean }>({
        role: "button",
        focus: "native",
        press: ({ api }, event) => api.toggle(event),
        state: (state) => ({
          label: state.phase === "idle" ? state.label : "Stop reading",
          reading: state.phase !== "idle",
        }),
        attrs: (state) => ({
          type: "button",
          "aria-pressed": state.phase === "idle" ? "false" : "true",
          "aria-disabled": state.canRead || state.phase !== "idle" ? undefined : "true",
          "data-kind-button": "",
          "data-read-aloud-part": "toggle",
        }),
      }),
      bar: slot({
        role: "group",
        present: (state) => state.phase !== "idle",
        attrs: (state) => ({
          "aria-label": "Reading controls",
          "data-read-aloud-part": "bar",
          "data-motion": state.motion,
        }),
      }),
      pause: slot<BaseSlotProps, { label: string; paused: boolean }>({
        role: "button",
        focus: "native",
        present: (state) => state.canPause && state.phase !== "idle",
        press: ({ api }) => api.togglePause(),
        state: (state) => ({
          label: state.phase === "paused" ? "Resume" : "Pause",
          paused: state.phase === "paused",
        }),
        attrs: () => ({ type: "button", "data-kind-button": "", "data-read-aloud-part": "pause" }),
        bind: (el, part) => part.api.recovery.bind(el, part),
      }),
      speed: slot<BaseSlotProps, { text: string; rate: number }>({
        role: "button",
        focus: "native",
        present: (state) => state.canRate && state.phase !== "idle",
        press: ({ api }, event) => api.nextRate(event),
        state: (state) => ({ text: rateText(state.rate), rate: state.rate }),
        attrs: (state) => ({
          type: "button",
          // The words are a number and a sign, so the name says what they are.
          "aria-label": `Reading speed, ${rateText(state.rate)}`,
          "data-kind-button": "",
          "data-read-aloud-part": "speed",
        }),
        bind: (el, part) => part.api.recovery.bind(el, part),
      }),
    };
  },
  agent: {
    actions: ["read", "stop", "pause", "resume", "setRate"],
  },
});
