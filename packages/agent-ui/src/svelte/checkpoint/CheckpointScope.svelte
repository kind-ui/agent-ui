<!--
  "Restore" and its choices, unless you pass children: a snippet that gets the Radio group's props.
-->
<script lang="ts">
  import type { CheckpointScopeState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { KindRadio, KindRadioGroup, KindRadioIndicator } from "../internal/radio/index.js";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Scope> = $props();
</script>

{#snippet fallback({ controller, defaultValue, options, label, readOnly }: CheckpointScopeState)}<span
    aria-hidden="true"
    data-checkpoint-scope-label="">{label}</span
  ><KindRadioGroup {controller} {defaultValue} {readOnly} aria-label={label} data-agent-hidden=""
    >{#each options as option (option.value)}<!-- svelte-ignore a11y_label_has_associated_control: the label wraps UI SDK's radio, which it names. --><label
          data-checkpoint-option=""
          ><KindRadio value={option.value} disabled={option.disabled}><KindRadioIndicator /></KindRadio
          >{option.label}{#if option.description}<span data-checkpoint-option-description="">{option.description}</span
            >{/if}{#if option.reason}<span data-checkpoint-option-reason="">{option.reason}</span
            >{/if}</label
        >{/each}</KindRadioGroup
  >{/snippet}

<parts.Scope {...props} children={children ?? fallback} />
