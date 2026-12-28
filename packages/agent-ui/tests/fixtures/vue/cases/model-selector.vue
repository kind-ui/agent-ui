<script lang="ts">
export const variants = [
  "cost",
  "all",
  "plain",
  "groups",
  "logos",
  "composer",
  "reduced",
  "refusing",
  "pinned",
  "sections",
  "large",
  "large-rail",
  "multiple",
] as const;
</script>

<script setup lang="ts">
import type { ChangeDetails } from "@ui-sdk/core";
import { createLocalStorage } from "@ui-sdk/core";
import { h, onMounted, type VNode } from "vue";
import {
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorTrigger,
} from "../../../../src/vue/model-selector.js";
import { Composer, ComposerInput, ComposerSubmit } from "../../../../src/vue/composer.js";
import { ReasoningEffort } from "../../../../src/vue/reasoning-effort.js";
import { expose } from "../../shared/expose.js";
import { controls } from "../../shared/full-composer.js";
import {
  cloudModel,
  costModels,
  iconModels,
  levels,
  manyModels,
  modelActions,
  models,
  scopedModels,
  selectionHost,
} from "../../shared/model-selector.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const { host, record } = selectionHost();
const refusing = props.variant === "refusing";
const plain = props.variant === "plain";
const motion = props.variant === "reduced" ? "reduced" : undefined;
const pages = props.variant === "groups" ? "groups" : undefined;

/** A logo's markup as an `svg` node, its attributes as they are and its contents as its inner HTML. */
const logo = (markup: string): VNode => {
  const [, attributes = "", contents = ""] = /^<svg([^>]*)>(.*)<\/svg>$/s.exec(markup) ?? [];
  const attrs: Record<string, string> = {};
  for (const [, name = "", value = ""] of attributes.matchAll(/([\w:-]+)="([^"]*)"/g)) attrs[name] = value;
  return h("svg", { ...attrs, innerHTML: contents });
};

const logoModels = iconModels(logo);
const onLogoModel = record("model");
const onSecond = record("second");
const onEffort = record("effort");
const ignore = () => undefined;

function onModel(value: string | null, details: ChangeDetails) {
  record("model")(value, details);
  if (refusing) details.cancel();
}
function onAction(id: string, details: ChangeDetails) {
  record("action")(id, details);
  if (refusing) details.cancel();
}

const pinned = props.variant === "pinned" || props.variant === "sections";
const large = props.variant === "large" || props.variant === "large-rail";
const storage = pinned ? createLocalStorage("kind-models") : undefined;
const many = large ? manyModels(Number(props.params.get("models") ?? 1000)) : [];
const onPinnedModel = record("model");
const onPinnedAction = record("action");
const onFavorites = (favorites: string[], details: ChangeDetails) =>
  record("favorites")(favorites.join(), details);

onMounted(() => expose({ kindHost: host }));
</script>

<template>
  <ModelSelector v-if="variant === 'multiple'" id="model" :models="scopedModels" :multiple="true" :default-value="[cloudModel]" motion="none" />
  <div v-else-if="pinned" class="p-6">
    <ModelSelector
      id="model"
      :models="logoModels"
      default-value="claude-sonnet-5.5"
      :actions="modelActions"
      :provider-rail="variant === 'pinned'"
      :storage="storage"
      :default-favorites="['gpt-6.1-sol', 'grok-4.7']"
      :default-recents="['gemini-3.8-flash']"
      @action="onPinnedAction"
      @value-change="onPinnedModel"
      @favorites-change="onFavorites"
    />
  </div>
  <div v-else-if="large" class="p-6">
    <ModelSelector
      id="model"
      :models="many"
      default-value="model-1"
      :provider-rail="variant === 'large-rail'"
      :default-favorites="[]"
      @value-change="onPinnedModel"
    />
  </div>
  <div v-else-if="variant === 'cost'" class="p-6">
    <ModelSelector id="model" :models="costModels" default-value="claude-sonnet-5.5" />
  </div>
  <div v-else-if="variant === 'composer'" class="p-4">
    <Composer aria-label="Message" :on-submit="ignore">
      <ComposerInput aria-label="Prompt" placeholder="Ask anything" />
      <div :style="controls">
        <ModelSelector id="model" :models="logoModels" default-value="claude-sonnet-5.5" />
        <ReasoningEffort id="effort" :levels="levels" default-value="medium" />
      </div>
      <ComposerSubmit />
    </Composer>
  </div>
  <div v-else-if="variant === 'logos'" class="flex flex-col gap-4 p-6">
    <ModelSelector
      id="model"
      :models="logoModels"
      default-value="claude-sonnet-5.5"
      @value-change="onLogoModel"
    />
    <div class="ps-32">
      <ModelSelector
        id="second"
        :models="logoModels"
        default-value="mai-code-2"
        @value-change="onSecond"
      />
    </div>
    <div class="ps-64">
      <ModelSelector id="third" :models="logoModels" default-value="gpt-6-astra">
        <ModelSelectorTrigger id="mine" />
        <ModelSelectorContent />
      </ModelSelector>
    </div>
  </div>
  <div v-else class="flex flex-col gap-4 p-6">
    <p id="above">Above</p>
    <div id="toolbar" class="flex items-center gap-2">
      <ModelSelector
        v-if="plain"
        id="model"
        :models="models"
        :pages="pages"
        :value="refusing ? 'gpt-5' : undefined"
        :default-value="refusing ? undefined : 'gpt-5'"
        :motion="motion"
        @value-change="onModel"
      />
      <ModelSelector
        v-else
        id="model"
        :models="models"
        :pages="pages"
        :value="refusing ? 'gpt-5' : undefined"
        :default-value="refusing ? undefined : 'gpt-5'"
        :actions="modelActions"
        :motion="motion"
        @value-change="onModel"
        @action="onAction"
      />
      <ReasoningEffort
        id="effort"
        :levels="levels"
        :value="refusing ? 'medium' : undefined"
        :default-value="refusing ? undefined : 'medium'"
        :motion="motion"
        @value-change="onEffort"
      />
      <span id="beside">Beside</span>
    </div>
  </div>
</template>
