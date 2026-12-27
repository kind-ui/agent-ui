<script lang="ts">
export const variants = ["palette", "plain", "all", "reduced", "refusing", "sheet"] as const;
</script>

<script setup lang="ts">
import type { ChangeDetails } from "@ui-sdk/core";
import { registerShortcut } from "@ui-sdk/core/shortcuts";
import { onMounted, onUnmounted, ref } from "vue";
import { Picker, PickerBackdrop, PickerContent } from "../../../../src/vue/picker.js";
import { expose } from "../../shared/expose.js";
import { paletteHost, paletteItems, paletteRecents } from "../../shared/palette.js";
import { pickerHost, placeActions, places } from "../../shared/picker.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const { host, record } = pickerHost();
const refusing = props.variant === "refusing";
const motion = props.variant === "reduced" ? "reduced" : undefined;
const presentation = props.variant === "sheet" ? "sheet" : undefined;

function onValue(value: string | null, details: ChangeDetails) {
  record("value")(value, details);
  if (refusing) details.cancel();
}
function onAction(id: string, details: ChangeDetails) {
  record("action")(id, details);
  if (refusing) details.cancel();
}

// A command palette: no trigger, opened by Mod+K, focus back to the editor as it closes.
const palette = paletteHost();
const paletteOpen = ref(false);
const wrap = ref(false);
function onSelect(value: string, details: ChangeDetails) {
  palette.record(value, details);
  if (value === "wrap") wrap.value = !wrap.value;
}
let unregister: (() => void) | undefined;

onMounted(() => {
  if (props.variant !== "palette") return expose({ kindHost: host });
  expose({ kindHost: palette.host });
  unregister = registerShortcut("mod+k", () => {
    paletteOpen.value = true;
  }, { description: "Command palette" });
});
onUnmounted(() => unregister?.());
</script>

<template>
  <div v-if="variant === 'palette'" class="p-6">
    <input id="editor" aria-label="Editor" />
    <button type="button" id="elsewhere">Elsewhere</button>
    <Picker
      id="palette"
      label="Command palette"
      placeholder="Type a command…"
      popup="dialog"
      :items="paletteItems(wrap)"
      :empty-items="paletteRecents"
      :open="paletteOpen"
      @open-change="(open: boolean) => (paletteOpen = open)"
      @select="onSelect"
    >
      <PickerBackdrop />
      <PickerContent final-focus="#editor" />
    </Picker>
  </div>
  <div v-else-if="variant === 'plain'" class="p-6">
    <Picker
      id="picker"
      label="Branch"
      :items="[
        { value: 'main', label: 'main' },
        { value: 'dev', label: 'dev' },
      ]"
    />
  </div>
  <div v-else class="flex flex-col gap-4 p-6">
    <p id="above">Above</p>
    <div class="flex items-center gap-2">
      <Picker
        id="picker"
        label="Work in"
        :items="places"
        :actions="placeActions"
        :value="refusing ? 'kind-ui/agent-ui' : undefined"
        :default-value="refusing ? undefined : 'kind-ui/agent-ui'"
        :motion="motion"
        :presentation="presentation"
        @value-change="onValue"
        @action="onAction"
      />
      <span id="beside">Beside</span>
    </div>
  </div>
</template>
