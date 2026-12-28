import { writeFile } from "node:fs/promises";
import type { CDPSession } from "@playwright/test";

export async function startTrace(client: CDPSession, profile: boolean) {
  const complete = new Promise<string>((resolve, reject) => {
    client.once("Tracing.tracingComplete", ({ stream }) => {
      if (stream) resolve(stream);
      else reject(new Error("Chromium did not return a trace stream"));
    });
  });
  await client.send("Tracing.start", {
    traceConfig: {
      includedCategories: [
        "devtools.timeline",
        "blink.user_timing",
        ...(profile
          ? ["loading", "disabled-by-default-devtools.timeline.frame", "disabled-by-default-v8.cpu_profiler"]
          : []),
      ],
    },
    transferMode: "ReturnAsStream",
  });

  return async (path?: string) => {
    await client.send("Tracing.end");
    const handle = await complete;
    const chunks: Buffer[] = [];
    try {
      for (;;) {
        const { data, base64Encoded, eof } = await client.send("IO.read", { handle });
        chunks.push(Buffer.from(data, base64Encoded ? "base64" : "utf8"));
        if (eof) break;
      }
      const body = Buffer.concat(chunks);
      if (path) await writeFile(path, body);
      return body;
    } finally {
      await client.send("IO.close", { handle });
    }
  };
}

type TraceEvent = {
  name: string;
  ts: number;
  tid: number;
  args?: { elementCount?: number };
};

export function coldStyleVisits(trace: Buffer) {
  const { traceEvents } = JSON.parse(trace.toString("utf8")) as { traceEvents: TraceEvent[] };
  const start = traceEvents.find(({ name }) => name === "heavy-thread-scroll-start");
  const end = traceEvents.find(({ name }) => name === "heavy-thread-scroll-end");
  if (!start || !end) throw new Error("Cold thread trace is missing scroll marks");
  const navigation = traceEvents.findLast(
    (event) => event.name === "navigationStart" && event.tid === start.tid && event.ts < start.ts,
  );
  if (!navigation) throw new Error("Cold thread trace is missing navigation");
  let mountStyleVisits = 0;
  let scrollStyleVisits = 0;
  for (const { name, ts, tid, args } of traceEvents) {
    if (name !== "UpdateLayoutTree" || tid !== start.tid || ts < navigation.ts || ts > end.ts) continue;
    if (ts < start.ts) mountStyleVisits += args?.elementCount ?? 0;
    else scrollStyleVisits += args?.elementCount ?? 0;
  }
  return { mountStyleVisits, scrollStyleVisits };
}
