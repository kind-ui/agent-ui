<!--
  A marker in the conversation that a person can restore. Restore opens a dialog that asks before calling
  `onRestore`. Any `children` replace the default parts.
-->
<script lang="ts">
  import type { CheckpointConfiguration } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import CheckpointDescription from "./CheckpointDescription.svelte";
  import CheckpointDisabledReason from "./CheckpointDisabledReason.svelte";
  import CheckpointLabel from "./CheckpointLabel.svelte";
  import CheckpointRestore from "./CheckpointRestore.svelte";
  import CheckpointRestored from "./CheckpointRestored.svelte";
  import { parts } from "./parts.js";

  type RootProps = ComponentProps<typeof parts.Root>;
  type Props = CheckpointConfiguration & {
    [K in keyof RootProps as K extends "restoreChoices" | "onRestore" ? never : K]: RootProps[K];
  };
  let { children, open = $bindable(), ...props }: Props = $props();
</script>

{#snippet fallback()}
  <CheckpointLabel
  /><CheckpointDescription
  /><parts.Line
  /><CheckpointDisabledReason
  /><CheckpointRestore
  /><CheckpointRestored />
{/snippet}

<parts.Root {...props} bind:open children={children ?? fallback} />
