<!--
  A typed answer's control, unless you pass children: an Input for an email, URL, date and time or decimal number, a
  Date Input, a Number Input for a whole number, a Switch for yes or no, and a Password Input with its reveal button
  for a secret.
-->
<script lang="ts">
  import type { QuestionFieldState } from "@kind-ui/agent-ui/core";
  import { DateInput } from "@ui-sdk/svelte/date-input";
  import { Input } from "@ui-sdk/svelte/input";
  import { NumberInput, NumberInputControl, NumberInputGroup } from "@ui-sdk/svelte/number-input";
  import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/svelte/password-input";
  import type { ComponentProps } from "svelte";
  import { KindSwitch, KindSwitchThumb } from "../internal/switch/index.js";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Field> = $props();
</script>

<!-- Part state is a proxy that only reads properties, so `"kind" in state` is always false. -->
{#snippet defaultField(partState: QuestionFieldState | Record<string, never>)}
  {const state = $derived(partState as QuestionFieldState)}
  {#if state.kind === "input"}
    <Input
      controller={state.controller}
      defaultValue={state.defaultValue}
      type={state.type}
      inputmode={state.inputMode}
      placeholder={state.placeholder}
      readOnly={state.readOnly}
      aria-label={state.label}
    />
  {:else if state.kind === "date"}
    <DateInput
      controller={state.controller}
      defaultValue={state.defaultValue}
      readOnly={state.readOnly}
      aria-label={state.label}
    />
  {:else if state.kind === "number"}
    <NumberInput
      controller={state.controller}
      defaultValue={state.defaultValue}
      min={state.min}
      max={state.max}
      readOnly={state.readOnly}
    >
      <NumberInputGroup>
        <NumberInputControl placeholder={state.placeholder} aria-label={state.label} />
      </NumberInputGroup>
    </NumberInput>
  {:else if state.kind === "boolean"}
    <KindSwitch
      controller={state.controller}
      defaultChecked={state.defaultChecked}
      readOnly={state.readOnly}
      aria-label={state.label}
    >
      <KindSwitchThumb />
    </KindSwitch>
  {:else if state.kind === "secret"}
    <PasswordInput controller={state.controller} readOnly={state.readOnly} autoComplete="off" data-agent-hidden="">
      <PasswordInputControl placeholder={state.placeholder} aria-label={state.label}
      /><PasswordInputToggle aria-label="Show secret" />
    </PasswordInput>
  {/if}
{/snippet}

<parts.Field {...props} children={children ?? defaultField} />
