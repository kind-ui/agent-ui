<script lang="ts">
export const variants = ["shell", "full", "mod-enter", "attachments"] as const;
</script>

<script setup lang="ts">
import type { AttachmentItem, ComposerDraft, MotionMode } from "@kind-ui/agent-ui/core";
import { createComposerController } from "@kind-ui/agent-ui/core";
import { computed, onMounted, shallowRef } from "vue";
import { Attachments } from "../../../../src/vue/attachments.js";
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
} from "../../../../src/vue/composer.js";
import { Queue } from "../../../../src/vue/queue.js";
import { expose } from "../../shared/expose.js";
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

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const unsettled = new Promise<void>(() => {});
const full = props.variant === "full" || props.variant === "mod-enter";
const { onSubmit, onStop } = full ? recorder() : { onSubmit: undefined, onStop: undefined };
const drafts = full ? { ...draftOptions(props.params), ...uploadOptions(props.params) } : {};

const mounted = shallowRef(true);
const engine = computed(() => props.params.has("engine"));
const running = shallowRef(engine.value);
const draft = shallowRef<ComposerDraft>({ text: "", tokens: [], attachments: [] });
const draftKey = shallowRef(props.params.get("draftKey") ?? "chat-1");
const items = shallowRef<AttachmentItem[]>(attachmentItems());
const controller = createComposerController();
const hostItems = shallowRef<AttachmentItem[]>();
const removeHostItem = (id: string) => {
  hostItems.value = hostItems.value?.filter((item) => item.id !== id);
};
const retryHostItem = (id: string) => {
  hostItems.value = hostItems.value?.map((item) =>
    item.id === id ? { id, name: item.name, progress: 0 } : item,
  );
};

const options = computed(() => ({
  ...drafts,
  ...(props.params.has("draft") ? { draftKey: draftKey.value } : {}),
  ...(props.params.has("controlled") ? { value: draft.value } : {}),
  ...(props.params.has("stop") ? { onStop } : {}),
  ...(props.params.has("focus") ? { focusOnPaste: true, focusOnOpen: true } : {}),
  ...(props.params.has("motion") ? { motion: props.params.get("motion") as MotionMode } : {}),
}));
const motion = props.params.has("motion") ? (props.params.get("motion") as MotionMode) : undefined;

const onValueChange = (value: ComposerDraft, details: { cancel(): void }) => {
  if ((window as { refuseEdits?: boolean }).refuseEdits) details.cancel();
  else draft.value = value;
};
const onKeydownCapture = (event: KeyboardEvent) => {
  if (event.key === "Enter" && (window as { blockEnter?: boolean }).blockEnter) event.preventDefault();
};
const remove = (id: string) => {
  items.value = items.value.filter((item) => item.id !== id);
};

onMounted(() => {
  if (full)
    expose({
      composerEditor: controller,
      setHostItems: (items: AttachmentItem[]) => {
        hostItems.value = items;
      },
      unmountComposer: () => {
        mounted.value = false;
      },
      remountComposer: () => {
        mounted.value = true;
      },
      setDraftKey: (key: string) => {
        draftKey.value = key;
      },
    });
  if (props.variant === "attachments")
    attachmentsHost((change) => {
      items.value = change(items.value);
    });
});
</script>

<template>
  <Composer
    v-if="variant === 'shell'"
    aria-label="Message"
    class="border-[rgb(1,2,3)] data-[pending]:opacity-50"
    :onSubmit="() => unsettled"
  >
    <ComposerInput aria-label="Prompt" />
    <ComposerSubmit>Send</ComposerSubmit>
  </Composer>
  <template v-else-if="full">
    <div v-if="mounted" class="mx-auto max-w-xl p-6">
      <Composer
        aria-label="Message"
        :controller="controller"
        :mentions="fixtureMentions(params)"
        :commands="fixtureCommands(params)"
        :history="history"
        accept="image/*,.txt,.md"
        :max-size="3072"
        :submit-on="variant === 'mod-enter' ? 'mod-enter' : 'enter'"
        :onSubmit="onSubmit"
        :hold-send="engine"
        :draft-stash="engine"
        :running="running"
        v-bind="options"
        @value-change="onValueChange"
      >
        <Queue v-if="engine" :motion="motion" />
        <ComposerAttachments :items="hostItems" @remove="removeHostItem" @retry="retryHostItem" />
        <ComposerInput
          aria-label="Prompt"
          placeholder="Ask anything. Type @ to mention, / for commands"
          @keydown.capture="onKeydownCapture"
        >
          <ComposerTriggerMenu />
        </ComposerInput>
        <ComposerAttach />
        <ComposerRestored />
        <ComposerSubmit>{{ params.has("custom") ? "Send prompt" : "" }}</ComposerSubmit>
        <ComposerStop>{{ params.has("custom") ? "Stop reply" : "" }}</ComposerStop>
        <span v-if="params.has('custom')" data-unplaced>Unplaced control</span>
        <template v-if="engine">
          <div style="grid-area: restored">
            <ComposerStash>Stash draft</ComposerStash>
            <ComposerRestoreStash>Restore stashed draft</ComposerRestoreStash>
          </div>
          <ComposerSendMenu><ComposerSteer /></ComposerSendMenu>
        </template>
      </Composer>
      <button v-if="engine" type="button" @click="running = false">Finish turn</button>
      <input v-if="params.has('focus')" aria-label="Elsewhere" />
    </div>
  </template>
  <div v-else-if="variant === 'attachments'" class="p-6">
    <Attachments aria-label="Files" :items="items" :motion="motion" @remove="remove" />
  </div>
  <p v-else data-no-case>No case</p>
</template>
