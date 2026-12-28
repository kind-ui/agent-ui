<script module lang="ts">
  export const variants = ["shell", "full", "mod-enter", "attachments"];
</script>

<script lang="ts">
  import type { AttachmentItem, ComposerDraft, ComposerOptions, MotionMode } from "@kind-ui/agent-ui/core";
  import { createComposerController } from "@kind-ui/agent-ui/core";
  import { Attachments } from "../../../../src/svelte/attachments/index.js";
  import {
    Composer,
    ComposerAttach,
    ComposerAttachments,
    ComposerInput,
    ComposerRestoreStash,
    ComposerRestored,
    ComposerSendMenu,
    ComposerStash,
    ComposerSteer,
    ComposerStop,
    ComposerSubmit,
    ComposerTriggerMenu,
  } from "../../../../src/svelte/composer/index.js";
  import { Queue } from "../../../../src/svelte/queue/index.js";
  import {
    attachmentItems,
    attachmentsHost,
    fixtureCommands,
    fixtureMentions,
    draftOptions,
    uploadOptions,
    history,
    recorder,
  } from "../../shared/composer.js";
  import { expose } from "../../shared/expose.js";

  let { variant, params }: { variant: string; params: URLSearchParams } = $props();

  const unsettled = new Promise<void>(() => {});
  const isFull = $derived(variant === "full" || variant === "mod-enter");
  const motion = $derived(params.has("motion") ? (params.get("motion") as MotionMode) : undefined);
  let mounted = $state(true);
  const engine = $derived(params.has("engine"));
  let finished = $state(false);
  let draft: ComposerDraft = $state.raw({ text: "", tokens: [], attachments: [] });
  let draftKey = $derived(params.get("draftKey") ?? "chat-1");
  const { onSubmit, onStop } = $derived(isFull ? recorder() : { onSubmit: undefined, onStop: undefined });
  const drafts = $derived(isFull ? { ...draftOptions(params), ...uploadOptions(params) } : {});
  const options: Partial<ComposerOptions> = $derived({
    ...drafts,
    ...(params.has("draft") ? { draftKey } : {}),
    ...(params.has("controlled") ? { value: draft } : {}),
    ...(params.has("stop") ? { onStop } : {}),
    ...(params.has("focus") ? { focusOnPaste: true, focusOnOpen: true } : {}),
    ...(motion ? { motion } : {}),
  });

  const onValueChange: ComposerOptions["onValueChange"] = (value, details) => {
    if ((window as { refuseEdits?: boolean }).refuseEdits) details.cancel();
    else draft = value;
  };
  let items: AttachmentItem[] = $state.raw(attachmentItems());
  const controller = createComposerController();
  let hostItems: AttachmentItem[] = $state.raw([]);
  const isRunning = $derived(engine && !finished);

  expose({
    composerEditor: controller,
    setHostItems: (next: AttachmentItem[]) => (hostItems = next),
    unmountComposer: () => (mounted = false),
    remountComposer: () => (mounted = true),
    setDraftKey: (next: string) => (draftKey = next),
  });
  attachmentsHost((change) => (items = change(items)));
</script>

{#if variant === "shell"}
  <Composer
    aria-label="Message"
    class="border-[rgb(1,2,3)] data-[pending]:opacity-50"
    onSubmit={() => unsettled}
  >
    <ComposerInput aria-label="Prompt"
    /><ComposerSubmit>Send</ComposerSubmit>
  </Composer>
{:else if isFull && mounted}
  <div class="mx-auto max-w-xl p-6">
    <Composer
      aria-label="Message"
      {controller}
      mentions={fixtureMentions(params)}
      commands={fixtureCommands(params)}
      {history}
      accept="image/*,.txt,.md"
      maxSize={3072}
      submitOn={variant === "mod-enter" ? "mod-enter" : "enter"}
      {onSubmit}
      holdSend={engine}
      draftStash={engine}
      running={isRunning}
      {...options}
      {onValueChange}
    >
      {#if engine}<Queue {motion} />{/if}<ComposerAttachments
        items={hostItems}
        onRemove={(id) => (hostItems = hostItems.filter((item) => item.id !== id))}
        onRetry={(id) => (hostItems = hostItems.map((item) =>
          item.id === id ? { id, name: item.name, progress: 0 } : item,
        ))}
      /><ComposerInput
        aria-label="Prompt"
        placeholder="Ask anything. Type @ to mention, / for commands"
        onkeydowncapture={(event: KeyboardEvent) => {
          if (event.key === "Enter" && (window as { blockEnter?: boolean }).blockEnter) event.preventDefault();
        }}
      >
        <ComposerTriggerMenu />
      </ComposerInput
      ><ComposerAttach
      /><ComposerRestored
      /><ComposerSubmit>{params.has("custom") ? "Send prompt" : ""}</ComposerSubmit
      ><ComposerStop>{params.has("custom") ? "Stop reply" : ""}</ComposerStop
      >{#if params.has("custom")}<span data-unplaced>Unplaced control</span>{/if}
      {#if engine}
        <div style="grid-area: restored">
          <ComposerStash>Stash draft</ComposerStash>
          <ComposerRestoreStash>Restore stashed draft</ComposerRestoreStash>
        </div>
        <ComposerSendMenu><ComposerSteer /></ComposerSendMenu>
      {/if}
    </Composer>
    {#if engine}<button type="button" onclick={() => (finished = true)}>Finish turn</button>{/if}
    {#if params.has("focus")}<input aria-label="Elsewhere" />{/if}
  </div>
{:else if variant === "attachments"}
  <div class="p-6">
    <Attachments
      aria-label="Files"
      {items}
      onRemove={(id: string) => (items = items.filter((item) => item.id !== id))}
      {...motion ? { motion } : {}}
    />
  </div>
{/if}
