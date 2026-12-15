import { h } from "vue";
import { defineToolRenderers, terminalTool } from "../../../src/vue/ai-sdk-chat.js";
import type { FixtureMessage } from "../shared/ai-sdk.js";

const define = defineToolRenderers<FixtureMessage>();

export const typed = define({
  get_weather: { output: ({ output }) => h("p", output?.sky) },
  run_command: terminalTool({ command: (input) => input.command, exitCode: (output) => output.code }),
});

// @ts-expect-error A tool the chat doesn't have.
define({ get_wether: { hidden: true } });
// @ts-expect-error `get_weather` takes a `city`, not a `town`.
define({ get_weather: { heading: ({ input }) => input.town ?? "" } });
// @ts-expect-error The output is `{ stdout, code }`; `command` is the input's.
define({ run_command: { output: ({ output }) => h("p", output?.command) } });
// @ts-expect-error A command is a string.
define({ run_command: terminalTool({ command: (input) => input.command?.length }) });
