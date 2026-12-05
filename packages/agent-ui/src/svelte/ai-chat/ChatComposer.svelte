<!--
  A Composer that sends to the chat and stops it. Without `children` it has attachments, a prompt, Attach, Send and
  Stop; `children` replace them, as Composer's do. Other props go to the Composer: name it with `aria-label`.
-->
<script lang="ts" generics="UI extends UIMessage">
  import {
    Composer,
    ComposerAttach,
    ComposerAttachments,
    ComposerInput,
    ComposerStop,
    ComposerSubmit,
  } from "../composer/index.js";
  import { type ChatComposerProps, chatActions, isRunning, type UIMessage } from "./view.js";

  let { chat, placeholder, children, value = $bindable(), ...props }: ChatComposerProps<UI> = $props();

  const actions = chatActions(() => chat);
  // Read from the chat itself, so a streamed chunk doesn't map the messages or update the Composer.
  const running = $derived(isRunning(chat.status));
</script>

<Composer {...props} bind:value {running} onSubmit={actions.submit} onStop={actions.stop}>
  {#if children}
    {@render children()}
  {:else}
    <ComposerAttachments
    /><ComposerInput aria-label="Prompt" {placeholder}
    /><ComposerAttach
    /><ComposerSubmit
    /><ComposerStop />
  {/if}
</Composer>
