<script lang="ts">
export const variants = ["cost", "all", "refusing", "controlled", "default-row", "multiple"] as const;
</script>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import type { ModelControlTarget } from "@kind-ui/agent-ui/core";
import { ModelControl } from "../../../../src/vue/model-control.js";
import { expose } from "../../shared/expose.js";
import {
  contextWindows,
  controlHost,
  levels,
  managedSettings,
  modelActions,
  moreModels,
  settings,
} from "../../shared/model-control.js";
import { costModels } from "../../shared/model-selector.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const { host, record } = controlHost();
const open = ref(false);
const openRow = ref<string | null>(null);
const multiple = ref<ModelControlTarget[]>([
  { model: "opus", effort: "medium" },
  { model: "terra", effort: "low" },
]);
function setOpen(next: boolean) {
  open.value = next;
  if (!next) openRow.value = null;
}

function onModel(value: string, details: { reason: string; source?: string; cancel: () => void }) {
  record("model")(value, details);
  if (props.variant === "refusing") details.cancel();
}

function onEffort(value: string, details: { reason: string; source?: string; cancel: () => void }) {
  record("effort")(value, details);
  if (props.variant === "refusing") details.cancel();
}

const onAction = record("action");
const onContextWindow = record("context-window");

function onValues(values: Record<string, unknown>, details: { id: string; reason: string; source?: string }) {
  record(details.id)(values[details.id], details);
}

onMounted(() => expose({ kindHost: host }));
</script>

<template>
  <div v-if="variant === 'cost'" class="p-6">
    <ModelControl id="control" :models="costModels" default-model="claude-sonnet-5.5" v-bind="managedSettings" />
  </div>
  <div v-else-if="variant === 'multiple'" class="p-6">
    <ModelControl id="control" :models="moreModels" :levels="levels" default-model="opus" v-model:multiple="multiple" />
    <output data-target-effort>{{ multiple[0]?.effort }}</output>
  </div>
  <div v-else class="p-6">
    <button v-if="variant === 'controlled'" type="button" @click="open = true; openRow = 'effort'">Open effort</button>
    <ModelControl
      id="control"
      :open="variant === 'controlled' ? open : undefined"
      :open-row="variant === 'controlled' ? openRow : undefined"
      :default-open-row="variant === 'default-row' ? 'effort' : undefined"
      :shortcut="variant === 'controlled' ? 'mod+k' : undefined"
      :row-shortcuts="variant === 'controlled' ? { effort: 'mod+e' } : undefined"
      :trigger-props="variant === 'controlled' ? { id: 'model-button', 'data-host-trigger': 'model' } : undefined"
      :models="moreModels"
      :levels="levels"
      :context-windows="contextWindows"
      :settings="settings"
      default-model="opus"
      default-effort="medium"
      default-context-window="1m"
      :default-values="{ fast: false }"
      :actions="modelActions"
      @action="onAction"
      @model-change="onModel"
      @effort-change="onEffort"
      @context-window-change="onContextWindow"
      @values-change="onValues"
      @open-change="setOpen"
      @open-row-change="openRow = $event"
    />
  </div>
</template>
