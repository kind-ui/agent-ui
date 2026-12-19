"use client";

import { math } from "@kind-ui/agent-ui/markdown/math";
import { mermaid } from "@kind-ui/agent-ui/markdown/mermaid";
import { Markdown } from "@/components/ui/markdown";

const extensions = [math(), mermaid()];

const source = `The retry waits $2^n \\cdot 250$ ms after the $n$th failure, so the total wait is

$$
\\sum_{n=0}^{k-1} 2^n \\cdot 250 = (2^k - 1) \\cdot 250
$$

\`\`\`mermaid
flowchart LR
  Request --> Failed{Failed?}
  Failed -- yes --> Wait --> Request
  Failed -- no --> Done
\`\`\`
`;

export default function MarkdownMathExample() {
  return <Markdown source={source} extensions={extensions} />;
}
