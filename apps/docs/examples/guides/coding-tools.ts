// The tools a route gives its agent, typed once: the chat's message type comes from them.
import { type InferUITools, jsonSchema, tool, type UIDataTypes, type UIMessage } from "ai";

export const tools = {
  read_file: tool({
    description: "Read a file in the project",
    inputSchema: jsonSchema<{ path: string }>({
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
    }),
    execute: async ({ path }) => ({
      path,
      content: "export function signIn(password: string) {\n  return password.length > 0;\n}\n",
    }),
  }),
  run_command: tool({
    description: "Run a shell command",
    inputSchema: jsonSchema<{ command: string }>({
      type: "object",
      properties: { command: { type: "string" } },
      required: ["command"],
    }),
    execute: async () => ({
      stdout:
        "\u001b[32m✓\u001b[0m signs in with the right password\n\u001b[31m✗\u001b[0m rejects an empty password\n\n\u001b[31m1 failing\u001b[0m",
      code: 1,
    }),
  }),
};

export type ChatMessage = UIMessage<unknown, UIDataTypes, InferUITools<typeof tools>>;
