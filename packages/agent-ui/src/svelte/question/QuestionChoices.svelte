<!-- A radio group for a single choice or a checkbox group for a multiple one, unless you pass children. -->
<script lang="ts">
  import type { QuestionOption } from "@kind-ui/agent-ui";
  import type { QuestionChoicesState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { KindCheckbox, KindCheckboxGroup, KindCheckboxIndicator } from "../internal/checkbox/index.js";
  import { KindRadio, KindRadioGroup, KindRadioIndicator } from "../internal/radio/index.js";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Choices> = $props();
</script>

{#snippet option(kind: "single" | "multiple", option: QuestionOption, index: number)}
  <!-- svelte-ignore a11y_label_has_associated_control: the label wraps UI SDK's radio or checkbox, which it names. -->
  <label data-question-option="">
    {#if kind === "single"}
      <KindRadio value={option.value} disabled={option.disabled}>
        <KindRadioIndicator />
      </KindRadio>
    {:else}
      <KindCheckbox value={option.value} disabled={option.disabled}>
        <KindCheckboxIndicator>
          <!-- Lucide's check, as the status mark draws it. -->
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="3.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </KindCheckboxIndicator>
      </KindCheckbox>
    {/if}<span data-question-option-text=""
    >
      <span>{option.label}</span
      >{#if option.description}<span data-question-option-description="">{option.description}</span>{/if}{#if option.disabledReason}<span data-question-option-description="">{option.disabledReason}</span>{/if}</span
    >{#if index < 9}<span aria-hidden="true" data-question-digit="">{index + 1}</span>{/if}
  </label>
{/snippet}

<!-- Part state is a proxy that only reads properties, so `"kind" in state` is always false. -->
{#snippet defaultChoices(partState: QuestionChoicesState | Record<string, never>)}
  {const state = $derived(partState as QuestionChoicesState)}
  {#if state.kind}
    {#if state.kind === "single"}
      <KindRadioGroup
        aria-labelledby={state.labelledBy}
        data-agent-hidden={state.agentHidden}
        controller={state.controller}
        defaultValue={state.defaultValue}
        readOnly={state.readOnly}
      >
        {#each state.options as item, index (item.value)}{@render option("single", item, index)}{/each}
      </KindRadioGroup>
    {:else}
      <KindCheckboxGroup
        data-agent-hidden={state.agentHidden}
        controller={state.controller}
        defaultValue={state.defaultValue}
        readOnly={state.readOnly}
      >
        {#each state.options as item, index (item.value)}{@render option("multiple", item, index)}{/each}
      </KindCheckboxGroup>
    {/if}
  {/if}
{/snippet}

<parts.Choices {...props} children={children ?? defaultChoices} />
