import type { FixtureMessage } from "./ai-sdk.js";

export function heavyThread(): FixtureMessage[] {
  return Array.from({ length: 11 }, (_, turn): FixtureMessage[] => {
    const id = `turn-${turn + 1}`;
    const path = `src/feature-${turn + 1}.ts`;
    const code = Array.from({ length: 80 }, (_, line) => `export const item${line} = ${turn + line};`);
    const patch = [
      `--- a/${path}`,
      `+++ b/${path}`,
      "@@ -1,80 +1,80 @@",
      ...code.map((line) => `-${line}`),
      ...code.map((line) => `+${line.replace("const", "let")}`),
      "",
    ].join("\n");

    return [
      {
        id: `${id}-question`,
        role: "user",
        parts: [{ type: "text", text: `Review feature ${turn + 1}.`, state: "done" }],
      },
      {
        id,
        role: "assistant",
        parts: [
          {
            type: "reasoning",
            text: `Inspect \`${path}\`, compare the declarations, and run the build.`,
            state: "done",
          },
          ...Array.from({ length: 12 }, (_, step): FixtureMessage["parts"] => [
            { type: "step-start" },
            {
              type: "tool-search_docs",
              toolCallId: `${id}-lookup-${step}`,
              state: "output-available",
              input: { query: `Feature ${turn + 1}, declaration ${step + 1}` },
              output: { query: `Declaration ${step + 1}`, hits: step },
            },
          ]).flat(),
          { type: "step-start" },
          {
            type: "tool-run_command",
            toolCallId: `${id}-build`,
            state: "output-available",
            input: { command: "npm run build" },
            output: {
              code: 0,
              stdout: Array.from(
                { length: 600 },
                (_, line) => `\u001b[32m[build]\u001b[0m checked module ${line + 1} for ${path}`,
              ).join("\n"),
            },
          },
          {
            type: "tool-apply_patch",
            toolCallId: `${id}-patch`,
            state: "output-available",
            input: { path, patch },
            output: { applied: path },
          },
          {
            type: "text",
            state: "done",
            text: [
              `## Feature ${turn + 1} review`,
              "The build passed. Here are the declarations before the change.",
              `\`\`\`ts\n${code.join("\n")}\n\`\`\``,
              "- Compared exports.\n- Checked the generated output.",
              "| Check | Result |\n| --- | --- |\n| Build | Passed |\n| Exports | Unchanged |",
            ].join("\n\n"),
          },
        ],
      },
    ];
  }).flat();
}
