// `harnessTools()` against a Claude Code `HarnessAgent`'s tools, as the harness UI guide types its messages. The
// adapter's built-in tool types only satisfy `ToolSet` with `exactOptionalPropertyTypes` off, so this project is apart.
import { HarnessAgent } from "@ai-sdk/harness/agent";
import { claudeCode } from "@ai-sdk/harness-claude-code";
import {
  type DynamicToolRenderers,
  defineToolRenderers,
  type ToolRenderers,
  terminalTool,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import { harnessTools } from "@kind-ui/agent-ui/adapters/ai-sdk/harness";
import type { InferUITools, UIMessage } from "ai";

// Only compiled: the type test never runs, so the agent never starts.
const agent = new HarnessAgent({ harness: claudeCode });
type HarnessMessage = UIMessage<unknown, never, InferUITools<typeof agent.tools>>;

const { tools, dynamic } = harnessTools<string>();
export const typed: ToolRenderers<HarnessMessage, string> = tools;
export const untyped: DynamicToolRenderers<string> = dynamic;

// A host's own renderer goes after the preset and keeps its typed input.
const own = defineToolRenderers<HarnessMessage, string>()({
  bash: terminalTool({ command: (input) => input.command }),
});
export const mine: ToolRenderers<HarnessMessage, string> = { ...tools, ...own };
