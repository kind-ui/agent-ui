import type { Snippet } from "svelte";
import {
  defineToolRenderers,
  type ToolRendererProps,
  terminalTool,
} from "../../../src/svelte/ai-sdk-chat/index.js";
import type { FixtureMessage } from "../shared/ai-sdk.js";

declare const weather: Snippet<[ToolRendererProps<FixtureMessage, "get_weather">]>;
declare const user: Snippet<[ToolRendererProps<FixtureMessage, "lookup_user">]>;

const define = defineToolRenderers<FixtureMessage>();

export const typed = define({
  get_weather: { output: weather },
  run_command: terminalTool({ command: (input) => input.command, exitCode: (output) => output.code }),
});

// @ts-expect-error A tool the chat doesn't have.
define({ get_wether: { hidden: true } });
// @ts-expect-error `get_weather` takes a `city`, not a `town`.
define({ get_weather: { heading: ({ input }) => input.town ?? "" } });
// @ts-expect-error A snippet for another tool's call.
define({ get_weather: { output: user } });
// @ts-expect-error A command is a string.
define({ run_command: terminalTool({ command: (input) => input.command?.length }) });
