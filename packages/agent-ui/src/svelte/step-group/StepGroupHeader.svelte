<script lang="ts">
  import { codeSpans } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { header } from "./parts.js";

  type RootProps = ComponentProps<typeof header.Root>;
  type Props = { [K in keyof RootProps as K extends "children" ? never : K]: RootProps[K] };

  let { open = $bindable(), ...props }: Props = $props();
</script>

<header.Root {...props} bind:open
  ><header.Trigger
    ><header.Icon
    /><header.Title
      >{#snippet children({ title })}{#each codeSpans(title) as piece, index}{#if index % 2}<code
            >{piece}</code
          >{:else}{piece}{/if}{/each}{/snippet}</header.Title
    ><header.Meta>{#snippet children({ meta })}{meta}{/snippet}</header.Meta
  ></header.Trigger
></header.Root>
