<!--
  A command and its output as a step: the command, its exit code and duration, its approval while it has one, then
  the output with its ANSI colors, following its end while it streams. Any `children` replace the default parts.
-->
<script lang="ts">
  import type { TerminalResizeState } from "@kind-ui/agent-ui/core";
  import { Resizable, ResizableHandle, ResizablePanel } from "@ui-sdk/svelte/resizable";
  import type { ComponentProps } from "svelte";
  import { untrack } from "svelte";
  import { parts } from "./parts.js";
  import TerminalApproval from "./TerminalApproval.svelte";
  import TerminalCommand from "./TerminalCommand.svelte";
  import TerminalExit from "./TerminalExit.svelte";
  import TerminalJump from "./TerminalJump.svelte";
  import TerminalMeta from "./TerminalMeta.svelte";
  import TerminalOutput from "./TerminalOutput.svelte";
  import TerminalOutputStatus from "./TerminalOutputStatus.svelte";
  import TerminalTitle from "./TerminalTitle.svelte";

  let { children, open = $bindable(), ...props }: ComponentProps<typeof parts.Root> = $props();
  const resizable = untrack(() => props.resizable);
</script>

{#snippet viewport()}<parts.Viewport><TerminalOutput /></parts.Viewport>{/snippet}

{#snippet output()}
  {#if resizable}
    <parts.Resize
      >{#snippet children(state: TerminalResizeState)}<Resizable
          orientation="vertical"
          step={4}
          onLayoutCommit={state.onLayoutCommit}
          data-terminal-resize-track=""
          ><ResizablePanel defaultSize={state.defaultSize} minSize="2.5rem" data-terminal-resize-panel=""
            >{@render viewport()}</ResizablePanel
          ><ResizableHandle aria-label="Resize output" data-terminal-resize-grip="" /><ResizablePanel inert
          /></Resizable
        >{/snippet}</parts.Resize
    >
  {:else}
    {@render viewport()}
  {/if}
{/snippet}

{#snippet fallback()}<parts.Trigger
    ><parts.Icon /><TerminalTitle /><TerminalExit /><TerminalMeta /></parts.Trigger
  ><TerminalApproval /><parts.Content
    ><div data-terminal-screen="" data-kind-code=""
      ><div data-terminal-header=""><TerminalCommand /><parts.Copy /></div
      ><TerminalOutputStatus />{@render output()}<TerminalJump /></div
    ></parts.Content
  >{/snippet}

<parts.Root {...props} bind:open children={children ?? fallback} />
