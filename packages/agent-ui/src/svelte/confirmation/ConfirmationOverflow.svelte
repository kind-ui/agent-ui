<script lang="ts">
  import { MenuTrigger } from "@ui-sdk/svelte/menu";
  import type { ComponentProps } from "svelte";
  import { KindMenu, KindMenuContent, KindMenuItem } from "../internal/menu/index.js";
  import { parts } from "./parts.js";
  import WithCode from "./WithCode.svelte";

  let { children: content, ...props }: ComponentProps<typeof parts.Overflow> = $props();
</script>

<parts.Overflow {...props}
  >{#snippet children(state)}{#if content}{@render content(state)}{:else}<KindMenu {...state.menu}
      ><MenuTrigger data-kind-button="ghost" data-agent-hidden="" disabled={state.disabled} focusableWhenDisabled>More options</MenuTrigger
      ><KindMenuContent>{#each state.options as option (option.id)}<KindMenuItem
          value={option.id}
          label={option.label}
          disabled={option.disabled}
          title={option.warning}
          destructive={option.variant === "danger"}
        ><WithCode text={option.label} /></KindMenuItem>{/each}</KindMenuContent></KindMenu>{/if}{/snippet}</parts.Overflow>
