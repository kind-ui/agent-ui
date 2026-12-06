import type { UIMessageChunk } from "ai";

/**
 * A recorded Claude Code run through `HarnessAgent`, as its route streams it: reads, a todo list, an edit, a command,
 * a search, a subagent, a compaction and a question for the person. The preview replays it in place of a route.
 */
export const harnessRun: UIMessageChunk[] = [
  {
    type: "start",
    messageId: "cc1",
  },
  {
    type: "start-step",
  },
  {
    type: "text-start",
    id: "t1",
  },
  {
    type: "text-delta",
    id: "t1",
    delta: "I'll look at sign in first.",
  },
  {
    type: "text-end",
    id: "t1",
  },
  {
    type: "tool-input-start",
    toolCallId: "cc-read",
    toolName: "read",
    providerExecuted: true,
    providerMetadata: {
      "claude-code": {
        nativeToolName: "Read",
      },
    },
  },
  {
    type: "tool-input-available",
    toolCallId: "cc-read",
    toolName: "read",
    input: {
      file_path: "src/sign-in.ts",
    },
    providerExecuted: true,
    providerMetadata: {
      "claude-code": {
        nativeToolName: "Read",
      },
    },
  },
  {
    type: "tool-output-available",
    toolCallId: "cc-read",
    output: "export function signIn(user) {\n  return session.create(user);\n}",
    providerExecuted: true,
  },
  {
    type: "tool-input-start",
    toolCallId: "cc-todo",
    toolName: "TodoWrite",
    providerExecuted: true,
  },
  {
    type: "tool-input-available",
    toolCallId: "cc-todo",
    toolName: "TodoWrite",
    input: {
      todos: [
        {
          content: "Read sign in",
          status: "completed",
          activeForm: "Reading sign in",
        },
        {
          content: "Guard a missing user",
          status: "in_progress",
          activeForm: "Guarding a missing user",
        },
        {
          content: "Run the tests",
          status: "pending",
          activeForm: "Running the tests",
        },
      ],
    },
    providerExecuted: true,
  },
  {
    type: "tool-output-available",
    toolCallId: "cc-todo",
    output: {
      oldTodos: [],
      newTodos: [],
    },
    providerExecuted: true,
  },
  {
    type: "tool-input-start",
    toolCallId: "cc-edit",
    toolName: "edit",
    providerExecuted: true,
    providerMetadata: {
      "claude-code": {
        nativeToolName: "Edit",
      },
    },
  },
  {
    type: "tool-input-delta",
    toolCallId: "cc-edit",
    inputTextDelta: '{"file_path": "src/sign-in.ts", "old_str',
  },
  {
    type: "tool-input-delta",
    toolCallId: "cc-edit",
    inputTextDelta: 'ing": "  return session.create(user);", "new_strin',
  },
  {
    type: "tool-input-delta",
    toolCallId: "cc-edit",
    inputTextDelta: 'g": "  if (!user) throw new Error(\\"No user\\");\\n  return session.create(user);"}',
  },
  {
    type: "tool-input-available",
    toolCallId: "cc-edit",
    toolName: "edit",
    input: {
      file_path: "src/sign-in.ts",
      old_string: "  return session.create(user);",
      new_string: '  if (!user) throw new Error("No user");\n  return session.create(user);',
    },
    providerExecuted: true,
    providerMetadata: {
      "claude-code": {
        nativeToolName: "Edit",
      },
    },
  },
  {
    type: "tool-output-available",
    toolCallId: "cc-edit",
    output: {
      filePath: "src/sign-in.ts",
    },
    providerExecuted: true,
  },
  {
    type: "tool-input-start",
    toolCallId: "cc-bash",
    toolName: "bash",
    providerExecuted: true,
    providerMetadata: {
      "claude-code": {
        nativeToolName: "Bash",
      },
    },
  },
  {
    type: "tool-input-available",
    toolCallId: "cc-bash",
    toolName: "bash",
    input: {
      command: "npm test",
      description: "Run the tests",
    },
    providerExecuted: true,
    providerMetadata: {
      "claude-code": {
        nativeToolName: "Bash",
      },
    },
  },
  {
    type: "tool-output-available",
    toolCallId: "cc-bash",
    output: {
      stdout: "\u001b[32m✓\u001b[0m 12 passing",
      stderr: "",
      interrupted: false,
    },
    providerExecuted: true,
  },
  {
    type: "tool-input-start",
    toolCallId: "cc-grep",
    toolName: "grep",
    providerExecuted: true,
    providerMetadata: {
      "claude-code": {
        nativeToolName: "Grep",
      },
    },
  },
  {
    type: "tool-input-available",
    toolCallId: "cc-grep",
    toolName: "grep",
    input: {
      pattern: "signIn",
      path: "src",
    },
    providerExecuted: true,
    providerMetadata: {
      "claude-code": {
        nativeToolName: "Grep",
      },
    },
  },
  {
    type: "tool-output-available",
    toolCallId: "cc-grep",
    output: "src/sign-in.ts\nsrc/app.ts",
    providerExecuted: true,
  },
  {
    type: "tool-input-start",
    toolCallId: "cc-agent",
    toolName: "Agent",
    providerExecuted: true,
  },
  {
    type: "tool-input-available",
    toolCallId: "cc-agent",
    toolName: "Agent",
    input: {
      description: "Review the change",
      prompt: "Review the sign in guard.",
      subagent_type: "code-reviewer",
    },
    providerExecuted: true,
  },
  {
    type: "tool-output-available",
    toolCallId: "cc-agent",
    output: {
      content: [
        {
          type: "text",
          text: "The guard is **correct**.",
        },
      ],
    },
    providerExecuted: true,
  },
  {
    type: "tool-input-start",
    toolCallId: "cc-compact",
    toolName: "compaction",
    providerExecuted: true,
    dynamic: true,
  },
  {
    type: "tool-input-available",
    toolCallId: "cc-compact",
    toolName: "compaction",
    input: {},
    providerExecuted: true,
    dynamic: true,
  },
  {
    type: "tool-output-available",
    toolCallId: "cc-compact",
    output: {
      trigger: "auto",
      summary: "Fixed sign in to guard a missing user; tests pass.",
      tokensBefore: 182000,
      tokensAfter: 41000,
    },
    providerExecuted: true,
    dynamic: true,
  },
  {
    type: "text-start",
    id: "t2",
  },
  {
    type: "text-delta",
    id: "t2",
    delta: "One question before I commit.",
  },
  {
    type: "text-end",
    id: "t2",
  },
  {
    type: "tool-input-start",
    toolCallId: "cc-ask",
    toolName: "askUserQuestions",
    providerMetadata: {
      "claude-code": {
        nativeToolName: "AskUserQuestion",
      },
    },
  },
  {
    type: "tool-input-available",
    toolCallId: "cc-ask",
    toolName: "askUserQuestions",
    input: {
      allowPartialAnswers: false,
      questions: [
        {
          id: "ship",
          question: "Commit the fix now?",
          options: [
            {
              id: "yes",
              label: "Yes, commit",
            },
            {
              id: "later",
              label: "Not yet",
            },
          ],
        },
      ],
    },
    providerMetadata: {
      "claude-code": {
        nativeToolName: "AskUserQuestion",
      },
    },
  },
  {
    type: "finish-step",
  },
  {
    type: "finish",
  },
];
