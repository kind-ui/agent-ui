import { type A2uiRequestProcessor, type AgentToRendererMessage, RendererState } from "@a2ui/agent";
import type { SurfaceAction, SurfaceActionMessage, SurfaceData, SurfaceMessage } from "../surface.js";
import type { DataPart, HistoryMessage, SurfaceText } from "./types.js";

type Limits = { envelope: number; payload: number };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === "string";
const text = (value: string): SurfaceText => ({ type: "text", text: value });

const encoder = new TextEncoder();
const MAX_ERROR = 1000;
const ACTION_KEYS = new Set([
  "name",
  "surfaceId",
  "sourceComponentId",
  "timestamp",
  "context",
  "userMessage",
  "catalogId",
  "metadata",
]);

/** The messages' JSON, or `undefined` once an envelope or the whole is over its limit; nothing else reads them first. */
function capped(messages: readonly unknown[], limits: Limits) {
  const envelopes: string[] = [];
  let total = 0;
  for (const message of messages) {
    let json: string;
    try {
      json = JSON.stringify(message) ?? "";
    } catch {
      // Nested too deeply to write.
      return undefined;
    }
    const size = encoder.encode(json).byteLength;
    total += size;
    if (size > limits.envelope || total > limits.payload) return undefined;
    envelopes.push(json);
  }
  return envelopes;
}

/** A surface's part as one message per kind: its components as they ended, then its data model updates in order. */
function fold(surfaceId: string, messages: SurfaceMessage[]): SurfaceMessage[] | undefined {
  let create: Record<string, unknown> | undefined;
  const components = new Map<string, unknown>();
  let data: SurfaceMessage[] = [];
  let deleted = false;
  for (const message of messages) {
    if (!isObject(message) || message.version !== "1.0") return undefined;
    const body = Object.values(message).find(isObject);
    if (!isObject(body) || body.surfaceId !== surfaceId) return undefined;
    if ("createSurface" in message || "deleteSurface" in message) {
      components.clear();
      data = [];
      create = "createSurface" in message ? body : undefined;
      deleted = "deleteSurface" in message;
    }
    if ("createSurface" in message || "updateComponents" in message) {
      if (!Array.isArray(body.components)) return undefined;
      for (const component of body.components)
        if (isObject(component) && isString(component.id)) components.set(component.id, component);
    } else if ("updateDataModel" in message) data.push(message);
  }
  if (deleted) return undefined;
  const folded = [...components.values()];
  const head: SurfaceMessage[] = create
    ? [{ version: "1.0", createSurface: { ...create, components: folded } }]
    : folded.length
      ? [{ version: "1.0", updateComponents: { surfaceId, components: folded } }]
      : [];
  return [...head, ...data];
}

/** Whether a data part's data is an action message whose shape A2UI's schema allows. */
function isAction(data: unknown): data is SurfaceAction {
  if (!isObject(data) || !isString(data.messageId) || !isObject(data.message)) return false;
  const message = data.message as Partial<SurfaceActionMessage> & Record<string, unknown>;
  if (message.version !== "1.0" || Object.keys(message).length !== 2 || !isObject(message.action))
    return false;
  const action = message.action as Record<string, unknown>;
  return (
    Object.keys(action).every((key) => ACTION_KEYS.has(key)) &&
    ["name", "surfaceId", "sourceComponentId", "timestamp"].every((key) => isString(action[key])) &&
    isObject(action.context) &&
    [action.userMessage, action.catalogId].every((value) => value === undefined || isString(value)) &&
    (action.metadata === undefined || isObject(action.metadata))
  );
}

/** Each `surfaceId` and component id an assistant message's surfaces hold, joined by a line break. */
function rendered(answer: HistoryMessage) {
  const found = new Set<string>();
  for (const part of answer.parts) {
    const data = part.type === "data-a2ui" ? ((part as DataPart).data as Partial<SurfaceData>) : undefined;
    if (!isString(data?.surfaceId) || !Array.isArray(data.messages)) continue;
    for (const message of data.messages) {
      const body = isObject(message) ? Object.values(message).find(isObject) : undefined;
      if (Array.isArray(body?.components))
        for (const component of body.components)
          if (isObject(component) && isString(component.id)) found.add(`${data.surfaceId}\n${component.id}`);
    }
  }
  return found;
}

/**
 * Converts generative UI's data parts for the model. A surface becomes the A2UI it holds, written as the model
 * writes it; a rejected block says why; an action becomes its A2UI message, unless it came from a surface that
 * is no longer live, which the model is told and the action dropped.
 */
export function dataPartConverter<Result>(
  processor: A2uiRequestProcessor,
  limits: Limits,
  messages: readonly HistoryMessage[],
  fallback: ((part: DataPart) => Result | undefined) | undefined,
): (part: DataPart) => SurfaceText | Result | undefined {
  // Whether each action is live, by its JSON: `convertToModelMessages` may hand over copies of the parts.
  const live = new Map<string, boolean>();
  let answer: HistoryMessage | undefined;
  let shown: Set<string> | undefined;
  for (const message of messages) {
    if (message.role === "assistant") {
      answer = message;
      shown = undefined;
    } else if (message.role === "user")
      for (const part of message.parts) {
        const { data } = part as DataPart;
        if (part.type !== "data-a2ui-action" || !isAction(data)) continue;
        const key = capped([data], limits)?.[0];
        if (key === undefined) continue;
        const { surfaceId, sourceComponentId } = data.message.action;
        if (answer && data.messageId === answer.id) shown ??= rendered(answer);
        const isLive =
          !!shown && data.messageId === answer?.id && shown.has(`${surfaceId}\n${sourceComponentId}`);
        // The same action sent twice is live only if both are.
        live.set(key, (live.get(key) ?? true) && isLive);
      }
  }

  const surface = (data: unknown) => {
    if (!isObject(data) || !isString(data.surfaceId) || !Array.isArray(data.messages)) return undefined;
    if (!capped(data.messages, limits)) return undefined;
    const folded = fold(data.surfaceId, data.messages as SurfaceMessage[]);
    if (!folded?.length) return undefined;
    try {
      new RendererState(processor.catalogs, { assumeUnknownSurfaces: true }).apply(folded);
      // Checked by `apply`, which throws otherwise.
      const checked = folded as AgentToRendererMessage[];
      const { parser } = processor;
      return text(parser.wrap([{ type: "a2ui", a2uiRaw: parser.decompile(checked), isFinal: true }]));
    } catch {
      return undefined;
    }
  };

  return (part) => {
    switch (part.type) {
      case "data-a2ui":
        return surface(part.data);
      case "data-a2ui-error": {
        const message = isObject(part.data) && isString(part.data.message) ? part.data.message : "";
        return text(`(An A2UI block here was rejected and not shown: ${message.slice(0, MAX_ERROR)})`);
      }
      case "data-a2ui-action": {
        const key = isAction(part.data) ? capped([part.data], limits)?.[0] : undefined;
        const isLiveAction = key === undefined ? undefined : live.get(key);
        if (isLiveAction === undefined) return undefined;
        const action = part.data as SurfaceAction;
        return isLiveAction
          ? text(`A2UI action:\n${JSON.stringify(action.message)}`)
          : text(
              `An A2UI action on surface ${JSON.stringify(action.message.action.surfaceId)} was dropped: ` +
                "that surface is from an earlier answer and no longer takes input.",
            );
      }
      default:
        return fallback?.(part);
    }
  };
}
