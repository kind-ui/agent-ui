<!--
  A Composer that sends to the chat and stops it, with the queue, attachments, a prompt, Attach, Send and Stop. `above`
  and `controls` add to those; `children` replace them, as Composer's do. ArrowUp brings back what the person sent,
  an unsent draft is kept per chat, and the prompt takes focus as a chat opens and a paste made outside any field.
  Other props go to the Composer: name it with `aria-label`.
-->
<script module lang="ts">
  import { createSessionStorage } from "@ui-sdk/core";

  // Every chat's draft, by its id, while the tab is open.
  const drafts = createSessionStorage("kind-chat-drafts");
</script>

<script lang="ts" generics="UI extends UIMessage">
  import { chatViewFor, composerSends, isRunning } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
  import {
    Composer,
    ComposerAttach,
    ComposerAttachments,
    ComposerInput,
    ComposerSendMenu,
    ComposerStop,
    ComposerSubmit,
  } from "../composer/index.js";
  import { ContextMeter } from "../context-meter/index.js";
  import { createSubscriber } from "svelte/reactivity";
  import { Queue } from "../queue/index.js";
  import { Status } from "../status/index.js";
  import { type ChatComposerProps, chatActions, type UIMessage } from "./view.js";
  import { followChat } from "./chat-view.svelte.js";

  let {
    chat,
    queue,
    steer,
    placeholder,
    above,
    controls,
    history,
    draftKey,
    contextSize,
    settings,
    children,
    value = $bindable(),
    ...props
  }: ChatComposerProps<UI> = $props();

  const actions = chatActions(
    () => chat,
    () => ({ queue, steer }),
  );
  // Read from the chat itself, so a streamed chunk doesn't map the messages or update the Composer.
  const running = $derived(isRunning(followChat(chat).status));
  // While the turn waits on the person, Send queues, or without a queue nothing sends until they answer.
  const waiting = $derived(chatViewFor(chat).waiting(followChat(chat)));
  const queued = $derived(chatViewFor(chat).queued(followChat(chat)));
  const sends = $derived(composerSends(actions, { queue, steer: steer !== undefined, waiting }));
  const sent = $derived(history === false ? undefined : (history ?? chatViewFor(chat).history(followChat(chat))));
  const usage = $derived(contextSize ? chatViewFor(chat).usage(followChat(chat)) : undefined);
  // The settings aren't reactive: follow them while `pending` is read.
  const following = $derived(settings && createSubscriber((update) => settings.subscribe(update)));
  const pending = $derived.by(() => {
    following?.();
    return settings?.pending(chat) ?? false;
  });
</script>

<Composer
  data-kind-chat=""
  draftStorage={drafts}
  focusOnOpen
  focusOnPaste
  {...props}
  history={sent}
  draftKey={draftKey === false ? undefined : (draftKey ?? chat.id)}
  {...sends}
  bind:value
  running={running || waiting}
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
      />{/if}{@render above?.()}<ComposerAttachments
    /><ComposerInput aria-label="Prompt" {placeholder}
    /><div data-chat-composer-controls=""
      ><ComposerAttach />{@render controls?.()}{#if usage && contextSize}<ContextMeter
          used={(usage.context.input ?? 0) + (usage.context.output ?? 0)}
          total={contextSize}
          usage={usage.thread}
          cost={usage.cost}
          currency={usage.currency}
        />{/if}</div
    >{#if pending}<Status
        status="pending"
        label="Applies to your next message"
        data-chat-settings-note=""
      />{/if}<ComposerSubmit
    /><ComposerStop
    /><ComposerSendMenu />
  {/if}
</Composer>
