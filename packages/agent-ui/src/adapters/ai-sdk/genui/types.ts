// The server entry's public types. They name no `ai` or `@a2ui/*` type, so its declarations type-check with
// `skipLibCheck` off whatever those packages' own declarations need.
import type { SurfaceData, SurfaceError } from "../surface.js";

/** A chunk the transform adds: a surface, written again as it streams, or a block it rejected. */
export type SurfaceChunk =
  { type: "data-a2ui"; id: string; data: SurfaceData } | { type: "data-a2ui-error"; data: SurfaceError };

/** A data part as `convertToModelMessages` hands it over. */
export type DataPart = { type: string; id?: string; data: unknown };

/** A chat message, as far as `convertDataPart` reads it. */
export type HistoryMessage = { id: string; role: string; parts: readonly { type: string }[] };

/** The text a generative UI data part becomes for the model. */
export type SurfaceText = { type: "text"; text: string };
