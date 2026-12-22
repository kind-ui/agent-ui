import {
  type A2uiRequestProcessor,
  ExpressCompiler,
  type ResponseStream,
  type StreamPart,
} from "@a2ui/agent";
import type { ProviderMetadata, UIMessageChunk } from "ai";
import type { SurfaceMessage } from "../surface.js";
import { compiledSize } from "./expansion.js";
import type { SurfaceChunk } from "./types.js";

type Chunk = UIMessageChunk;
type Emit = (chunk: Chunk | SurfaceChunk) => void;

const OPEN = "<a2ui>";
const CLOSE = "</a2ui>";
// The model's text is fed in slices no longer than this, so a block over its limit is cut off before the
// validator reads the slice that crosses it.
const SLICE = 4096;
// While a block streams, its text is checked and fed at least this often, and its surfaces' parts are written
// again no sooner than this after the last write.
const INTERVAL = 150;
// Or once this much of a block's text waits.
const BATCH = 512;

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

/** When a surface's part is written: as the stream goes, as a block ends, or as the answer ends. */
type Moment = "stream" | "block" | "end";

/**
 * One surface's part: what has been written, and what waits for the next write. The part is written as soon as
 * the surface is created and at the end of the block that created it; otherwise only once it has doubled since the
 * last write (and, while its block streams, no sooner than `INTERVAL` after it), and at the end of the answer. So
 * every write but those two and the last is at least twice the one before, and what crosses the wire stays near 3
 * times the final part however many blocks update the surface.
 */
class SurfaceWriter {
  readonly messages: SurfaceMessage[] = [];
  private pending: SurfaceMessage[] = [];
  // An upper bound on what `pending` adds to the part, since compacting only drops messages.
  private pendingSize = 0;
  // Each component as last queued, so a component the stream emits again unchanged isn't sent twice.
  private readonly queued = new Map<string, string>();
  private written = 0;
  private writtenAt = Number.NEGATIVE_INFINITY;
  private settled = false;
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
    this.pendingSize += JSON.stringify(message).length + 1;
  }

  write(moment: Moment) {
    const settling = moment === "block" && !this.settled;
    if (moment === "block") this.settled = true;
    if (this.pending.length === 0) return;
    const force = this.written === 0 || moment === "end" || settling;
    const base = this.written || this.frame;
    if (
      !force &&
      (base + this.pendingSize < 2 * this.written ||
        (moment === "stream" && Date.now() - this.writtenAt < INTERVAL))
    )
      return;
    const pending = compact(this.pending);
    let size = base;
    let count = this.messages.length;
    for (const message of pending) size += JSON.stringify(message).length + (count++ > 0 ? 1 : 0);
    if (!force && size < 2 * this.written) return;
    this.messages.push(...pending);
    this.pending = [];
    this.pendingSize = 0;
    this.written = size;
    this.writtenAt = Date.now();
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
  // The open block's text: what has been fed, then what waits to be.
  private block = "";
  private waiting = "";
  private fedAt = Number.NEGATIVE_INFINITY;
  // The end of the text read so far, for a tag split across slices.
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
    if (this.waiting) this.feedBlock(undefined);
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
    this.answer.writeSurfaces("end");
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
      this.recent = "";
      this.stream = this.answer.openStream();
      const rest = text.slice(end + CLOSE.length);
      if (rest) this.read(rest, providerMetadata);
      return;
    }
    const inBlock = this.stream.isInBlock;
    // A slice ends at the tag that opens or closes a block, so a block's text is read apart from the text around it.
    const tag = inBlock ? CLOSE : OPEN;
    const window = this.recent + slice;
    const at = window.indexOf(tag, Math.max(0, this.recent.length - tag.length + 1));
    const cut = at + tag.length - this.recent.length;
    if (at >= 0 && cut < slice.length) {
      this.read(slice.slice(0, cut), providerMetadata);
      this.read(slice.slice(cut), providerMetadata);
      return;
    }
    this.recent = window.slice(1 - CLOSE.length);
    if (inBlock) {
      // A block's text waits, and is checked before it's fed: in batches, since checking parses the whole block.
      this.block += slice;
      this.waiting += slice;
      if (bytes(this.block) - (at >= 0 ? CLOSE.length : 0) > this.answer.maxBlockBytes)
        return this.reject(`The block is longer than ${this.answer.maxBlockBytes} bytes, so it wasn't read.`);
      if (at >= 0 || this.waiting.length >= BATCH || Date.now() - this.fedAt >= INTERVAL)
        this.feedBlock(providerMetadata);
      return;
    }
    let parts: StreamPart[];
    try {
      parts = this.stream.feed(slice);
    } catch (error) {
      this.show(partialResults(error), providerMetadata);
      return this.reject(errorText(error), at >= 0 ? "" : undefined);
    }
    this.show(parts, providerMetadata);
    if (this.stream.isInBlock) {
      this.block = at >= 0 ? "" : slice;
      this.waiting = "";
      this.fedAt = Date.now();
    }
    this.answer.writeSurfaces(this.stream.isInBlock ? "stream" : "block");
  }

  /** Feeds the block's waiting text, unless what the block would compile to is over its limit. */
  private feedBlock(providerMetadata: ProviderMetadata | undefined) {
    const text = this.block.endsWith(CLOSE) ? this.block.slice(0, -CLOSE.length) : this.block;
    if (this.answer.compiledSize(text) > this.answer.maxCompiledSize)
      return this.reject(
        `The block names its values so often that it would compile to more than ${this.answer.maxCompiledSize} characters, so it wasn't read.`,
      );
    const waiting = this.waiting;
    this.waiting = "";
    this.fedAt = Date.now();
    let parts: StreamPart[];
    try {
      parts = this.stream.feed(waiting);
    } catch (error) {
      this.show(partialResults(error), providerMetadata);
      return this.reject(errorText(error));
    }
    this.show(parts, providerMetadata);
    if (!this.stream.isInBlock) this.block = "";
    this.answer.writeSurfaces(this.stream.isInBlock ? "stream" : "block");
  }

  /**
   * Shows the error in the block's place. The rest of the block, from what waits to be fed, is skipped to its
   * closing tag, unless `rest` says the block has ended (`undefined`: none was open) or holds what follows.
   */
  private reject(message: string, rest = this.waiting) {
    const open = this.block !== "" || this.waiting !== "" || this.stream.isInBlock;
    this.block = "";
    this.waiting = "";
    this.breakText();
    this.answer.emit({ type: "data-a2ui-error", data: { message } });
    this.answer.writeSurfaces("block");
    this.recent = "";
    if (rest === undefined || !open) this.stream = this.answer.openStream();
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

  private readonly compiler: ExpressCompiler;
  private readonly components: ReadonlySet<string>;
  readonly maxCompiledSize: number;

  constructor(
    private readonly processor: A2uiRequestProcessor,
    readonly maxBlockBytes: number,
    readonly emit: Emit,
  ) {
    this.state = processor.createState();
    this.compiler = new ExpressCompiler(processor.catalogs);
    this.components = new Set(processor.catalogs.flatMap((catalog) => [...catalog.components.keys()]));
    this.maxCompiledSize = 8 * maxBlockBytes;
  }

  compiledSize(text: string) {
    return compiledSize(this.compiler, this.components, text);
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
    if (surface.messages.length === 0) surface.write("stream");
  }

  writeSurfaces(moment: Moment) {
    for (const surface of this.surfaces.values()) surface.write(moment);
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
    this.writeSurfaces("end");
  }
}

export function transformStream<Input extends { type: string }>(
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
        // A UI message stream's chunks; the ones the transform doesn't read pass through as they are.
        answer.read(chunk as unknown as Chunk);
      },
      flush() {
        answer.end(false);
      },
    }),
  );
}
