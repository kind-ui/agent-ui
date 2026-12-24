import { readFileSync } from "node:fs";
import { genui } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui/server";

export async function compileCompletion(completion, { expectNoUi = false } = {}) {
  if (!completion.trim()) return { error: "Empty completion", hasSurface: false, messages: [] };

  const id = "answer";
  const input = ReadableStream.from([
    { type: "text-start", id },
    { type: "text-delta", id, delta: completion },
    { type: "text-end", id },
    { type: "finish", finishReason: "stop" },
  ]);
  const surfaces = new Map();
  let error = null;
  for await (const chunk of genui().transform(input)) {
    if (chunk.type === "data-a2ui") surfaces.set(chunk.id, chunk.data.messages);
    else if (chunk.type === "data-a2ui-error") error ??= chunk.data.message;
  }

  const hasSurface = surfaces.size > 0;
  if (expectNoUi) {
    if (hasSurface) error ??= "Expected no UI, but a surface was emitted";
    // The upstream restraint scorer counts attempted blocks, even for a carrier the app ignores.
    else if (/<a2ui(?:-json)?\b[^>]*>/i.test(completion)) {
      error ??= "Expected no UI, but the completion contained an A2UI block";
    }
  }
  if (!expectNoUi && !hasSurface) error ??= "No surface was emitted";
  return { error, hasSurface, messages: error ? [] : [...surfaces.values()].flat() };
}

if (import.meta.main) {
  const expectNoUi = process.argv[2] === "--expect-no-ui";
  console.log(JSON.stringify(await compileCompletion(readFileSync(0, "utf8"), { expectNoUi })));
}
