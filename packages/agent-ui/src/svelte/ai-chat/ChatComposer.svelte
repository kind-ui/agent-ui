<!--
  A Composer that sends to the chat and stops it, with the queue, attachments, a prompt, Attach, Send and Stop, and
  with `settings` a Model Control and an Approval Mode. `above` and `controls` add to those; `children` replace them,
  as Composer's do. ArrowUp brings back what the person sent,
  and an unsent draft is kept per chat. Other props go to the Composer: name it with `aria-label`.
-->
<script module lang="ts">
  import { createSessionStorage } from "@ui-sdk/core";

  // Every chat's draft, by its id, while the tab is open.
  const drafts = createSessionStorage("kind-chat-drafts");
</script>

<script lang="ts" generics="UI extends UIMessage">
  import {
    type ChatSettings,
    chatSettingsChanges,
    composerSends,
    type TurnSettings,
  } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { createSubscriber } from "svelte/reactivity";
  import { ApprovalMode } from "../approval-mode/index.js";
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
  import { ModelControl } from "../model-control/index.js";
  import { Queue } from "../queue/index.js";
  import { Status } from "../status/index.js";
  import { type ChatComposerProps, chatActions, isRunning, type UIMessage, viewOf } from "./view.js";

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
    models,
    levels,
    contextWindows,
    approvalMode,
    children,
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
  const waiting = $derived(viewOf(chat).waiting(chat));
  const queued = $derived(viewOf(chat).queued(chat));
  const sends = $derived(composerSends(actions, { queue, steer: steer !== undefined, waiting }));
  const sent = $derived(history === false ? undefined : (history ?? viewOf(chat).history(chat)));
  const usage = $derived(contextSize ? viewOf(chat).usage(chat) : undefined);
  // The settings aren't reactive: follow them while they're read.
  const follow = (given: TurnSettings<ChatSettings>) => createSubscriber((update) => given.subscribe(update));
  const following = $derived(settings && follow(settings));
  const chosen = $derived.by(() => {
    following?.();
    return settings?.get();
  });
  const changes = $derived(settings && chatSettingsChanges(settings));
  const pending = $derived(chosen !== undefined && (settings?.pending(chat) ?? false));
</script>

<Composer
  data-kind-chat=""
  draftStorage={drafts}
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
      ><ComposerAttach />{#if chosen && changes && models?.length}<ModelControl
          {models}
          {levels}
          {contextWindows}
          model={chosen.model}
          effort={chosen.effort}
          contextWindow={chosen.contextWindow}
          onModelChange={changes.onModelChange}
          onEffortChange={changes.onEffortChange}
          onContextWindowChange={changes.onContextWindowChange}
        />{/if}{#if chosen && changes && approvalMode}<ApprovalMode
          modes={approvalMode === true ? undefined : approvalMode}
          value={chosen.mode}
          onValueChange={changes.onModeChange}
        />{/if}{@render controls?.()}{#if usage && contextSize}<ContextMeter
          used={(usage.input ?? 0) + (usage.output ?? 0)}
          total={contextSize}
          {usage}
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
