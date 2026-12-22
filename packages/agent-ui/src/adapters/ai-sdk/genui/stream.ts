import type { A2uiRequestProcessor, ResponseStream, StreamPart } from "@a2ui/agent";
import type { ProviderMetadata, UIMessageChunk } from "ai";
import type { SurfaceData, SurfaceError, SurfaceMessage } from "../surface.js";

/** A chunk the transform adds: a surface, written again as it streams, or a block it rejected. */
export type SurfaceChunk =
  { type: "data-a2ui"; id: string; data: SurfaceData } | { type: "data-a2ui-error"; data: SurfaceError };

type Chunk = UIMessageChunk;
type Emit = (chunk: Chunk | SurfaceChunk) => void;

const OPEN = "<a2ui>";
const CLOSE = "</a2ui>";
// The model's text is fed in slices no longer than this, so a block over its limit is cut off before the
// validator reads the slice that crosses it.
const SLICE = 4096;
// A surface's part is written again at most this often, and only once it has doubled since the last write
// (or at the end of its block), so what crosses the wire stays under 3 times the surface's final part.
const INTERVAL = 150;

const encoder = new TextEncoder();
const bytes = (text: string) => encoder.encode(text).byteLength;

function* slices(text: string) {
  for (let start = 0; start < text.length; ) {
    let end = Math.min(start + SLICE, text.length);
    // Keep a surrogate pair in one slice.
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1] ?? "")) end -= 1;
    yield text.slice(start, end);
    start = end;
  }
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const partialResults = (error: unknown): StreamPart[] => {
  const parts = (error as { partialResults?: unknown } | null)?.partialResults;
  return Array.isArray(parts) ? parts : [];
};

const surfaceOf = (message: SurfaceMessage) => {
  for (const key of [
    "createSurface",
    "updateComponents",
    "updateDataModel",
    "deleteSurface",
    "callRendererFunction",
  ])
    if (key in message) return (message[key] as { surfaceId?: unknown }).surfaceId;
  return undefined;
};

type Component = { id: string };
const componentsOf = (message: SurfaceMessage) =>
  ((message.createSurface ?? message.updateComponents) as { components?: Component[] } | undefined)
    ?.components;

/** One surface's part: what has been written, and what waits for the next write. */
class SurfaceWriter {
  readonly messages: SurfaceMessage[] = [];
  private pending: SurfaceMessage[] = [];
  // Each component as last queued, so a component the stream emits again unchanged isn't sent twice.
  private readonly queued = new Map<string, string>();
  private written = 0;
  private writtenAt = Number.NEGATIVE_INFINITY;
  private readonly frame: number;

  constructor(
    readonly surfaceId: string,
    private readonly emit: Emit,
  ) {
    this.frame = JSON.stringify({ surfaceId, messages: [] }).length;
  }

  add(message: SurfaceMessage) {
    if ("createSurface" in message || "deleteSurface" in message) this.queued.clear();
    const components = componentsOf(message);
    if (components && "updateComponents" in message) {
      const changed = components.filter(
        (component) => this.queued.get(component.id) !== JSON.stringify(component),
      );
      if (changed.length === 0) return;
      if (changed.length < components.length)
        message = {
          ...message,
          updateComponents: { ...(message.updateComponents as object), components: changed },
        };
    }
    for (const component of componentsOf(message) ?? [])
      this.queued.set(component.id, JSON.stringify(component));
    this.pending.push(message);
  }

  /** Writes the part, unless it was written less than `INTERVAL` ago or hasn't doubled since. */
  write(force: boolean) {
    if (this.pending.length === 0) return;
    const pending = compact(this.pending);
    let size = this.written || this.frame;
    let count = this.messages.length;
    for (const message of pending) size += JSON.stringify(message).length + (count++ > 0 ? 1 : 0);
    const now = Date.now();
    if (!force && (now - this.writtenAt < INTERVAL || size < 2 * this.written)) return;
    this.messages.push(...pending);
    this.pending = [];
    this.written = size;
    this.writtenAt = now;
    this.emit({
      type: "data-a2ui",
      id: this.surfaceId,
      data: { surfaceId: this.surfaceId, messages: this.messages.slice() },
    });
  }
}

/**
 * Drops what a later message in the same write replaces: an earlier version of a component, and an earlier
 * `updateDataModel` of the same path. Nothing is moved, and nothing crosses a `createSurface` or `deleteSurface`.
 */
function compact(messages: SurfaceMessage[]) {
  const components = new Set<string>();
  const paths = new Set<string>();
  const kept: SurfaceMessage[] = [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    let message = messages[index] as SurfaceMessage;
    if ("createSurface" in message || "deleteSurface" in message) {
      components.clear();
      paths.clear();
    } else if ("updateComponents" in message) {
      const update = message.updateComponents as { components: Component[] };
      const latest = update.components.filter((component) => !components.has(component.id));
      for (const component of update.components) components.add(component.id);
      if (latest.length === 0) continue;
      if (latest.length < update.components.length)
        message = { ...message, updateComponents: { ...update, components: latest } };
    } else if ("updateDataModel" in message) {
      const path = (message.updateDataModel as { path?: string }).path ?? "/";
      if (paths.has(path)) continue;
      paths.add(path);
    }
    kept.push(message);
  }
  return kept.reverse();
}

/** One text part of the model's answer, read through an A2UI stream: text, surfaces and rejected blocks. */
class TextReader {
  private stream: ResponseStream<StreamPart>;
  private segment = 0;
  private open = false;
  private blockBytes = 0;
  // The end of the text fed outside a block, for an opening tag split across slices.
  private recent = "";
  // While a rejected block is skipped: the text read since, up to its closing tag.
  private skipping: string | undefined;

  constructor(
    private readonly start: Extract<Chunk, { type: "text-start" }>,
    private readonly answer: Answer,
  ) {
    this.stream = answer.openStream();
  }

  feed(text: string, providerMetadata: ProviderMetadata | undefined) {
    for (const slice of slices(text)) this.read(slice, providerMetadata);
  }

  end(chunk: Extract<Chunk, { type: "text-end" }>, aborted: boolean) {
    if (this.skipping === undefined) {
      let parts: StreamPart[];
      try {
        parts = this.stream.close();
      } catch (error) {
        parts = [...partialResults(error), { type: "error", error } as StreamPart];
      }
      this.show(aborted ? parts.filter((part) => part.type !== "error") : parts, undefined);
    }
    if (this.open) this.answer.emit({ ...chunk, id: this.id });
    this.answer.writeSurfaces(true);
  }

  private get id() {
    return this.segment === 0 ? this.start.id : `${this.start.id}:${this.segment}`;
  }

  private read(slice: string, providerMetadata: ProviderMetadata | undefined) {
    if (this.skipping !== undefined) {
      const text = this.skipping + slice;
      const end = text.indexOf(CLOSE);
      if (end < 0) {
        this.skipping = text.slice(-(CLOSE.length - 1));
        return;
      }
      this.skipping = undefined;
      this.blockBytes = 0;
      this.recent = "";
      this.stream = this.answer.openStream();
      const rest = text.slice(end + CLOSE.length);
      if (rest) this.read(rest, providerMetadata);
      return;
    }
    const inBlock = this.stream.isInBlock;
    if (!inBlock) {
      // Feed up to the end of an opening tag on its own, so what follows it is counted before it's fed.
      const at = (this.recent + slice).indexOf(OPEN);
      const cut = at + OPEN.length - this.recent.length;
      if (at >= 0 && cut < slice.length) {
        this.read(slice.slice(0, cut), providerMetadata);
        this.read(slice.slice(cut), providerMetadata);
        return;
      }
    } else {
      const end = slice.indexOf(CLOSE);
      this.blockBytes += bytes(end < 0 ? slice : slice.slice(0, end));
      if (this.blockBytes > this.answer.maxBlockBytes)
        return this.reject(
          `The block is longer than ${this.answer.maxBlockBytes} bytes, so it wasn't read.`,
          slice,
        );
    }
    let parts: StreamPart[];
    try {
      parts = this.stream.feed(slice);
    } catch (error) {
      this.show(partialResults(error), providerMetadata);
      return this.reject(errorText(error), inBlock || slice.includes(OPEN) ? slice : undefined);
    }
    this.show(parts, providerMetadata);
    if (!inBlock) {
      const fed = this.recent + slice;
      this.recent = fed.slice(1 - OPEN.length);
      if (this.stream.isInBlock) this.blockBytes = fed.endsWith(OPEN) ? 0 : bytes(slice);
    } else if (!this.stream.isInBlock) this.recent = slice.slice(1 - OPEN.length);
    this.answer.writeSurfaces(!this.stream.isInBlock);
  }

  /** Shows the error in the block's place and skips the rest of the block, from `rest`, if it's still open. */
  private reject(message: string, rest: string | undefined) {
    this.breakText();
    this.answer.emit({ type: "data-a2ui-error", data: { message } });
    this.answer.writeSurfaces(true);
    this.recent = "";
    if (rest === undefined) this.stream = this.answer.openStream();
    else {
      this.skipping = "";
      this.read(rest, undefined);
    }
  }

  private show(parts: StreamPart[], providerMetadata: ProviderMetadata | undefined) {
    for (const part of parts) {
      if (part.type === "text") {
        if (!part.text) continue;
        if (!this.open) {
          const { providerMetadata: startMetadata } = this.start;
          this.answer.emit({
            type: "text-start",
            id: this.id,
            ...(this.segment === 0 && startMetadata ? { providerMetadata: startMetadata } : {}),
          });
          this.open = true;
        }
        this.answer.emit({
          type: "text-delta",
          id: this.id,
          delta: part.text,
          ...(providerMetadata ? { providerMetadata } : {}),
        });
      } else {
        this.breakText();
        if (part.type === "error")
          this.answer.emit({ type: "data-a2ui-error", data: { message: errorText(part.error) } });
        else for (const message of part.a2ui) this.answer.add(message as SurfaceMessage);
      }
    }
  }

  private breakText() {
    if (!this.open) return;
    this.answer.emit({ type: "text-end", id: this.id });
    this.open = false;
    this.segment += 1;
  }
}

/** One answer's stream: its text parts, and the surfaces they write, checked against one renderer state. */
class Answer {
  private readonly state;
  private readonly readers = new Map<string, TextReader>();
  private readonly surfaces = new Map<string, SurfaceWriter>();

  constructor(
    private readonly processor: A2uiRequestProcessor,
    readonly maxBlockBytes: number,
    readonly emit: Emit,
  ) {
    this.state = processor.createState();
  }

  openStream() {
    return this.processor.openStream({ state: this.state, afterRejectedBlock: "continue" });
  }

  add(message: SurfaceMessage) {
    const surfaceId = surfaceOf(message);
    if (typeof surfaceId !== "string") return;
    let surface = this.surfaces.get(surfaceId);
    if (!surface) {
      surface = new SurfaceWriter(surfaceId, this.emit);
      this.surfaces.set(surfaceId, surface);
    }
    surface.add(message);
    // A new surface takes its place in the answer at once.
    if (surface.messages.length === 0) surface.write(true);
  }

  writeSurfaces(force: boolean) {
    for (const surface of this.surfaces.values()) surface.write(force);
  }

  read(chunk: Chunk) {
    switch (chunk.type) {
      case "text-start":
        this.readers.set(chunk.id, new TextReader(chunk, this));
        return;
      case "text-delta": {
        const reader = this.readers.get(chunk.id);
        if (reader) reader.feed(chunk.delta, chunk.providerMetadata);
        else this.emit(chunk);
        return;
      }
      case "text-end": {
        const reader = this.readers.get(chunk.id);
        this.readers.delete(chunk.id);
        if (reader) reader.end(chunk, false);
        else this.emit(chunk);
        return;
      }
      case "finish":
      case "abort":
      case "error":
        // A block an aborted or failed answer left open was cut off, not rejected.
        this.end(chunk.type !== "finish");
        this.emit(chunk);
        return;
      default:
        this.emit(chunk);
    }
  }

  /** Ends the text parts still open, as the answer ends. */
  end(aborted: boolean) {
    for (const [id, reader] of this.readers) reader.end({ type: "text-end", id }, aborted);
    this.readers.clear();
    this.writeSurfaces(true);
  }
}

export function transformStream<Input extends Chunk>(
  processor: A2uiRequestProcessor,
  maxBlockBytes: number,
  stream: ReadableStream<Input>,
): ReadableStream<Input | SurfaceChunk> {
  let answer: Answer;
  return stream.pipeThrough(
    new TransformStream<Input, Input | SurfaceChunk>({
      start(controller) {
        answer = new Answer(processor, maxBlockBytes, (chunk) =>
          controller.enqueue(chunk as Input | SurfaceChunk),
        );
      },
      transform(chunk) {
        answer.read(chunk);
      },
      flush() {
        answer.end(false);
      },
    }),
  );
}
