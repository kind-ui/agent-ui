// A chat server scripted from a test: every request answers with a UI message stream the test writes chunk by chunk,
// as a resumable route or a Workflow run would, so a test can drop a stream mid-turn and answer the reconnect.

export interface ScriptedRequest {
  method: string;
  url: string;
  body: unknown;
}

export interface ScriptedStream {
  request: ScriptedRequest;
  /** Sends UI message chunks as server-sent events. */
  push(...chunks: object[]): void;
  /** Ends the response, with or without a `finish` chunk. */
  end(): void;
  /** Breaks the connection, as a dropped network does. */
  fail(error?: unknown): void;
  /** With `holdResumes`, answers a resume request, which waits until then. */
  answer(): void;
}

export interface ScriptedServer {
  fetch: typeof globalThis.fetch;
  /** Every request, in order. */
  requests: ScriptedRequest[];
  /** The responses still open or ended, in order. */
  streams: ScriptedStream[];
  /** Answers the next request whose method and URL match with `response` instead of a stream. */
  reply(match: (request: ScriptedRequest) => boolean, response: () => Response): void;
}

const encoder = new TextEncoder();
const abortError = () => new DOMException("The request was aborted", "AbortError");

/** `holdResumes` keeps each `GET` waiting for its stream's `answer()`, so a test sees the reconnect before it lands. */
export function scriptedServer({
  runId = "run-1",
  holdResumes = false,
}: {
  runId?: string;
  holdResumes?: boolean;
} = {}): ScriptedServer {
  const requests: ScriptedRequest[] = [];
  const streams: ScriptedStream[] = [];
  const replies: { match: (request: ScriptedRequest) => boolean; response: () => Response }[] = [];
  const fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    if (init.signal?.aborted) throw abortError();
    const url = String(input instanceof Request ? input.url : input);
    const request = {
      method: (init.method ?? "GET").toUpperCase(),
      url,
      body: typeof init.body === "string" ? JSON.parse(init.body) : undefined,
    };
    requests.push(request);
    const at = replies.findIndex((each) => each.match(request));
    const replied = at === -1 ? undefined : replies.splice(at, 1)[0];
    if (replied) return replied.response();
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    let open = true;
    const body = new ReadableStream<Uint8Array>({
      start(each) {
        controller = each;
      },
      cancel() {
        open = false;
      },
    });
    const close = (end: () => void) => {
      if (!open) return;
      open = false;
      end();
    };
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    init.signal?.addEventListener("abort", () => close(() => controller.error(abortError())));
    streams.push({
      answer,
      request,
      push: (...chunks) => {
        for (const chunk of chunks)
          if (open) controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
      },
      end: () => close(() => controller.close()),
      fail: (error = new TypeError("network error")) => close(() => controller.error(error)),
    });
    if (holdResumes && request.method === "GET") await answered;
    if (init.signal?.aborted) throw abortError();
    return new Response(body, {
      headers: { "content-type": "text/event-stream", "x-workflow-run-id": runId },
    });
  };
  return {
    fetch: fetch as typeof globalThis.fetch,
    requests,
    streams,
    reply: (match, response) => void replies.push({ match, response }),
  };
}

/** The chunks a turn starts with, then its words. */
export const answerChunks = (messageId: string, text: string) => [
  { type: "start", messageId },
  { type: "start-step" },
  { type: "text-start", id: "t1" },
  { type: "text-delta", id: "t1", delta: text },
];

/** The chunks a turn ends with. */
export const finishChunks = () => [
  { type: "text-end", id: "t1" },
  { type: "finish-step" },
  { type: "finish", finishReason: "stop" },
];
