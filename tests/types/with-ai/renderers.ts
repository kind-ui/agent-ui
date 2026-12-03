// The tool renderer types against AI SDK 7's own tool and message types.
import {
  type DataRenderers,
  diffTool,
  type ToolRendererProps,
  type ToolRenderers,
  terminalTool,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import { type InferUITools, jsonSchema, tool, type UIMessage } from "ai";

const tools = {
  read_file: tool({
    inputSchema: jsonSchema<{ path: string }>({ type: "object", properties: { path: { type: "string" } } }),
    execute: async () => ({ content: "" }),
  }),
  run_command: tool({
    inputSchema: jsonSchema<{ command: string }>({
      type: "object",
      properties: { command: { type: "string" } },
    }),
    execute: async () => ({ stdout: "", code: 0 }),
  }),
  apply_patch: tool({
    inputSchema: jsonSchema<{ path: string; patch: string }>({
      type: "object",
      properties: { path: { type: "string" }, patch: { type: "string" } },
    }),
    execute: async () => ({ applied: true }),
  }),
};
type ChatMessage = UIMessage<
  unknown,
  { weather: { city: string; temp: number } },
  InferUITools<typeof tools>
>;

const renderers: ToolRenderers<ChatMessage, string> = {
  read_file: {
    heading: ({ input, status }) => `${status === "complete" ? "Read" : "Reading"} \`${input.path ?? ""}\``,
    output: ({ output, input }) => `${input.path}: ${output?.content}`,
  },
  run_command: terminalTool({
    command: (input) => input.command,
    output: (output) => output.stdout,
    exitCode: (output) => output.code,
  }),
  apply_patch: diffTool({ path: (input) => input.path, patch: (input) => input.patch }),
};

const errors: ToolRenderers<ChatMessage, string> = {
  // @ts-expect-error A tool the chat doesn't have.
  read_files: { hidden: true },
  // @ts-expect-error `read_file` takes a `path`, not a `name`.
  read_file: { heading: ({ input }) => input.name ?? "" },
  // @ts-expect-error The output is `{ stdout, code }`; `command` is the input's.
  run_command: { output: ({ output }) => output?.command ?? "" },
  apply_patch: terminalTool({
    // @ts-expect-error A command is a string.
    command: (input) => input.path?.length,
  }),
};

const render = (props: ToolRendererProps<ChatMessage, "read_file">) => {
  const path: string | undefined = props.input.path;
  // @ts-expect-error The output isn't the input.
  const wrong: string = props.output?.path.length;
  return [path, wrong];
};

const data: DataRenderers<ChatMessage, string> = {
  weather: ({ data }) => `${data.city} ${data.temp}`,
  // @ts-expect-error A data part the chat doesn't have.
  stock: () => "",
};

export { data, errors, render, renderers };
