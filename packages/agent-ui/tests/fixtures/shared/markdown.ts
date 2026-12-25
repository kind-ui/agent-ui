import {
  createMarkdownEngine,
  type MarkdownEngine,
  type MarkdownExtension,
  type Token,
} from "@kind-ui/agent-ui/core";
import { math } from "../../../src/core/markdown/math.js";
import { mermaid } from "../../../src/core/markdown/mermaid.js";
import longAnswer from "../../core/fixtures/long-answer.md?raw";

export { highlight as shikiHighlight } from "../../../src/core/code-block/shiki.js";
export { longAnswer };

export const extensions = [math(), mermaid()];

/** Math and Mermaid, each once readable and once not. */
export const mathAndDiagrams = `Euler's identity, $e^{i\\pi} + 1 = 0$, ties five constants together.

$$
\\int_0^1 x^2\\,dx = \\frac{1}{3}
$$

A formula KaTeX can't read: $\\notacommand{x}$.

\`\`\`mermaid
flowchart LR
  Request --> Failed{Failed?}
  Failed -- yes --> Wait[Wait and retry] --> Request
  Failed -- no --> Done
\`\`\`

\`\`\`mermaid
not a diagram
\`\`\`
`;

export const answer = `## Retry with backoff

Wrap the request in a loop that waits a little longer after each failure, and give up after a few tries. Keep the delay **bounded** so a long outage doesn't stall the queue.

\`\`\`ts
async function retry<T>(run: () => Promise<T>, tries = 4): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt + 1 >= tries) throw error;
      await sleep(2 ** attempt * 250);
    }
  }
}
\`\`\`

| Attempt | Delay | Total wait | Notes |
| ------: | ----: | ---------: | :---------------------------------------- |
| 1 | 250 ms | 250 ms | Most transient errors clear here. |
| 2 | 500 ms | 750 ms | |
| 3 | 1 s | 1.75 s | Log a warning with the request id. |
| 4 | 2 s | 3.75 s | Give up and surface the error to the user. |

- Retry only idempotent requests.
- Add jitter, so clients that failed together don't retry together.

> Read the \`Retry-After\` header first when the server sends one.
`;

export const unsafe = "A [bad link](javascript:alert(1)) and <img src=x onerror=alert(1)> stay text.";

export const details = `The retry gives up after four attempts.

<details>
<summary>Why **four**, not \`five\`?</summary>

A fifth attempt waits 4 s more, past the gateway's timeout.

- Attempts 1 to 4 finish within 3.75 s.

<details open>
<summary>Timings</summary>

| Attempt | Waits |
| --- | ---: |
| 1 | 250 ms |

</details>

</details>

Nothing else changes.
`;

/** Targets the default link refuses, which a host's components turn into its own. */
export const references = `Read [\`src/retry.ts\` line 12](src/retry.ts:12), [the earlier chat](thread:42) and [a bad one](javascript:alert(1)).

![A graph of retries](/graph.svg "Retries") and [![A badge](/badge.svg)](https://example.com/status) sit beside \`src/auth.ts\` and \`npm test\`.

\`\`\`ts title=retry.ts
await sleep(delay);
\`\`\`

<details>
<summary>Why \`src/auth.ts\` waits</summary>

It retries.

</details>
`;

/** Where a reference goes in the host's app, or nothing for one it doesn't know. */
export const resolveReference = (source: string): string | undefined => {
  if (/^thread:\d+$/.test(source)) return `/threads/${source.slice("thread:".length)}`;
  return /^src\/[\w./-]+(?::\d+)?$/.test(source) ? `/files/${source}` : undefined;
};

export const wideTable = `| Region | Requests | Errors | p50 | p95 | p99 | Saturation | Owner | Escalation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| us-east-1 | 18,204,113 | 1,204 | 41 ms | 120 ms | 380 ms | 62% | Platform | #platform-oncall |
| eu-west-1 | 9,412,870 | 377 | 38 ms | 101 ms | 290 ms | 48% | Platform | #platform-oncall |
`;

/** Each `set`: the parses it took, how many blocks it returned that weren't final before it, and how many are final now. */
export type EngineRecord = { parses: number; open: number; final: number };

export function recordedEngine(extensions: MarkdownExtension[] = []): {
  engine: MarkdownEngine;
  records: EngineRecord[];
} {
  const engine = createMarkdownEngine({ extensions });
  const records: EngineRecord[] = [];
  let finalBefore = 0;
  return {
    records,
    engine: {
      set(source, streaming) {
        const parsesBefore = engine.stats().parses;
        const blocks = engine.set(source, streaming);
        const final = blocks.filter((block) => block.final).length;
        records.push({
          parses: engine.stats().parses - parsesBefore,
          open: blocks.length - finalBefore,
          final,
        });
        finalBefore = final;
        return blocks;
      },
      stats: () => engine.stats(),
    },
  };
}

export type HighlightRequest = { code: string; resolve: (tokens: Token[]) => void };

/** A highlighter whose results the test resolves, in any order. */
export function deferredHighlight() {
  const requests: HighlightRequest[] = [];
  const highlight = (code: string) =>
    new Promise<Token[]>((resolve) => {
      requests.push({ code, resolve });
    });
  return { highlight, requests };
}
