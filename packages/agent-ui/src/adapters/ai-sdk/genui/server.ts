// Generative UI on the server: the prompt and the stream that checks the model's A2UI, over `@a2ui/agent`. Node only.
import {
  A2uiRequestProcessor,
  Catalog,
  type CatalogApi,
  CatalogConfig,
  ComponentPruningTransformer,
} from "@a2ui/agent";
import type { UIMessageChunk } from "ai";
import { basicCatalogDocument, kindCatalogDocument } from "./catalogs.js";
import { type DataPart, type DataPartConverter, dataPartConverter, type HistoryMessage } from "./history.js";
import { type SurfaceChunk, transformStream } from "./stream.js";

export type { DataPart, DataPartConverter, HistoryMessage } from "./history.js";
export type { SurfaceChunk } from "./stream.js";

export interface GenuiOptions {
  /**
   * The catalogs the renderer holds, in the order the model reads about them: `"basic"`, A2UI's basic catalog;
   * `"kind"`, Agent UI's Kind catalog; or a host's own, as a `CatalogConfig`. Both of Agent UI's by default.
   */
  catalogs?: readonly ("basic" | "kind" | CatalogConfig)[];
  /** Only these components, from whichever catalog defines them; every component by default. */
  components?: readonly string[];
  /**
   * The most one A2UI block's text may hold, in UTF-8 bytes; 32,768 by default. A longer block is rejected
   * before it's checked. A surface's part sent back in the chat's history may hold 8 times this in one message
   * and 16 times it in all, past which it's left out before it's checked.
   */
  maxBlockBytes?: number;
}

export interface Genui {
  /** The instructions for the system prompt: A2UI's compact notation and the catalogs' components. */
  prompt: string;
  /**
   * The answer's UI message stream with each A2UI block taken out of its text: in its place, a `data-a2ui` part
   * per surface, written again as the surface streams, or a `data-a2ui-error` part for a block that was rejected.
   */
  transform<Chunk extends UIMessageChunk>(
    stream: ReadableStream<Chunk>,
  ): ReadableStream<Chunk | SurfaceChunk>;
  /**
   * The `convertDataPart` option of `convertToModelMessages` and `createAgentUIStream`, for these `messages`.
   * Other data parts go to `fallback`, if given.
   */
  convertDataPart<Part extends DataPart>(
    messages: readonly HistoryMessage[],
    fallback?: DataPartConverter<Part>,
  ): DataPartConverter<Part>;
}

const DEFAULT_BLOCK_BYTES = 32_768;

let builtIn: { basic: CatalogApi; kind: CatalogApi } | undefined;
const catalog = (name: "basic" | "kind") => {
  builtIn ??= { basic: Catalog.fromJson(basicCatalogDocument), kind: Catalog.fromJson(kindCatalogDocument) };
  return builtIn[name];
};

/** Generative UI for an AI SDK route: the prompt, the stream that checks the model's A2UI, and its history. */
export function genui(options: GenuiOptions = {}): Genui {
  const maxBlockBytes = options.maxBlockBytes ?? DEFAULT_BLOCK_BYTES;
  if (!Number.isInteger(maxBlockBytes) || maxBlockBytes < 1024)
    throw new RangeError(`maxBlockBytes must be a whole number of at least 1024, not ${maxBlockBytes}`);
  const pruning = options.components && [new ComponentPruningTransformer([...options.components])];
  const catalogs = (options.catalogs ?? ["basic", "kind"])
    .map((entry) => {
      const resolved = typeof entry === "string" ? catalog(entry) : entry.transformedCatalog;
      return pruning ? new CatalogConfig(resolved, pruning).transformedCatalog : resolved;
    })
    .filter((each) => each.components.size > 0);
  const processor = new A2uiRequestProcessor(catalogs);
  const limits = { envelope: 8 * maxBlockBytes, payload: 16 * maxBlockBytes };

  return {
    prompt: processor.promptSnippet,
    transform: (stream) => transformStream(processor, maxBlockBytes, stream),
    convertDataPart: (messages, fallback) => dataPartConverter(processor, limits, messages, fallback),
  };
}
