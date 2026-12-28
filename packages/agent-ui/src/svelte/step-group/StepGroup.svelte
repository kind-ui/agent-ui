<!--
  One line that names a turn's work and opens to its content. Its `children` are that content, the host's own steps
  or anything else; to arrange the parts yourself, use `StepGroupRoot`.
-->
<script lang="ts">
  import type { ComponentProps, Snippet } from "svelte";
  import { parts } from "./parts.js";
  import StepGroupMeta from "./StepGroupMeta.svelte";
  import StepGroupTitle from "./StepGroupTitle.svelte";

  type RootProps = ComponentProps<typeof parts.Root>;
  type Props = { [K in keyof RootProps as K extends "children" ? never : K]: RootProps[K] } & {
    /** The group's content: the steps, like a `StepList` of `Tool`s, `Terminal`s or `Subagent`s, or anything else. */
    children?: Snippet;
  };

  let { children: steps, open = $bindable(), ...props }: Props = $props();
</script>

<parts.Root {...props} bind:open
  ><parts.Trigger
    ><parts.Icon
    /><StepGroupTitle
    /><StepGroupMeta
  /></parts.Trigger
  ><parts.Content
    ><parts.Children>{@render steps?.()}</parts.Children
  ></parts.Content
></parts.Root>
