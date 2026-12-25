"use client";

import { highlight } from "@kind-ui/agent-ui/highlight/shiki";
import { CodeBlock } from "@/components/ui/code-block";

const code = `// Fails loudly rather than returning a half-read config.
export async function loadConfig(url = "/config.json") {
  const response = await fetch(url);
  if (!response.ok) throw new Error(\`\${url}: \${response.status}\`);
  return (await response.json()) as { retries: number; verbose: boolean };
}`;

export default function CodeBlockHighlightExample() {
  return <CodeBlock aria-label="config.ts" code={code} language="ts" highlight={highlight} />;
}
