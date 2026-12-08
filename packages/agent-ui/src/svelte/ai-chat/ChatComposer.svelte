<!--
  A Composer that sends to the chat and stops it. Without `children` it has the queue, attachments, a prompt, Attach,
  Send and Stop; `children` replace them, as Composer's do. Other props go to the Composer: name it with `aria-label`.
-->
<script lang="ts" generics="UI extends UIMessage">
  import { composerSends, waitsOnPerson } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import {
    Composer,
    ComposerAttach,
    ComposerAttachments,
    ComposerInput,
    ComposerSendMenu,
    ComposerStop,
    ComposerSubmit,
  } from "../composer/index.js";
  import { Queue } from "../queue/index.js";
  import { type ChatComposerProps, chatActions, isRunning, type UIMessage, viewOf } from "./view.js";

  let {
    chat,
    queue,
    steer,
    placeholder,
    children,
    disabled,
    value = $bindable(),
    ...props
  }: ChatComposerProps<UI> = $props();

  const actions = chatActions(
    () => chat,
    () => ({ queue, steer }),
  );
  // Read from the chat itself, so a streamed chunk doesn't map the messages or update the Composer.
  const running = $derived(isRunning(chat.status));
  // While the turn waits on the person, Send queues, or without a queue nothing sends until they answer.
  const waiting = $derived(waitsOnPerson(chat));
  const queued = $derived(viewOf(chat).queued(chat));
  const sends = $derived(composerSends(actions, { queue, steer: steer !== undefined, waiting }));
</script>

<Composer
  {...props}
  {...sends}
  bind:value
  running={running || waiting}
  disabled={disabled || (waiting && !queue)}
  onSubmit={actions.submit}
  onStop={waiting ? undefined : actions.stop}
>
  {#if children}
    {@render children()}
  {:else}
    {#if queue}<Queue
        label="Queued messages"
        items={queued}
        onSend={actions.sendQueuedNow}
        onEdit={actions.editQueued}
        onRemove={actions.removeQueued}
      />{/if}<ComposerAttachments
    /><ComposerInput aria-label="Prompt" {placeholder}
    /><ComposerAttach
    /><ComposerSubmit
    /><ComposerStop
    /><ComposerSendMenu />
  {/if}
</Composer>
