<script module lang="ts">
  export const variants = ["palette", "plain", "all", "reduced", "refusing", "sheet"];
</script>

<script lang="ts">
  import type { ChangeDetails } from "@ui-sdk/core";
  import { registerShortcut } from "@ui-sdk/core/shortcuts";
  import { Picker, PickerBackdrop, PickerContent } from "../../../../src/svelte/picker/index.js";
  import { expose } from "../../shared/expose.js";
  import { paletteHost, paletteItems, paletteRecents } from "../../shared/palette.js";
  import { pickerHost, placeActions, places } from "../../shared/picker.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  const { host, record } = pickerHost();
  // A command palette: no trigger, opened by Mod+K, focus back to the editor as it closes.
  const palette = paletteHost();
  $effect(() => expose({ kindHost: variant === "palette" ? palette.host : host }));
  const refusing = $derived(variant === "refusing");
  let paletteOpen = $state(false);
  let wrap = $state(false);
  $effect(() => {
    if (variant !== "palette") return;
    return registerShortcut(
      "mod+k",
      () => {
        paletteOpen = true;
      },
      { description: "Command palette" },
    );
  });
</script>

{#if variant === "palette"}
  <div class="p-6">
    <input id="editor" aria-label="Editor" /><button type="button" id="elsewhere">Elsewhere</button
    ><Picker
      id="palette"
      label="Command palette"
      placeholder="Type a command…"
      popup="dialog"
      items={paletteItems(wrap)}
      emptyItems={paletteRecents}
      bind:open={paletteOpen}
      onSelect={(value: string, details: ChangeDetails<string>) => {
        palette.record(value, details);
        if (value === "wrap") wrap = !wrap;
      }}
    >
      <PickerBackdrop /><PickerContent finalFocus="#editor" />
    </Picker>
  </div>
{:else if variant === "plain"}
  <div class="p-6">
    <Picker
      id="picker"
      label="Branch"
      items={[
        { value: "main", label: "main" },
        { value: "dev", label: "dev" },
      ]}
    />
  </div>
{:else}
  <div class="flex flex-col gap-4 p-6">
    <p id="above">Above</p
    ><div class="flex items-center gap-2">
      <Picker
        id="picker"
        label="Work in"
        items={places}
        actions={placeActions}
        {...refusing ? { value: "kind-ui/agent-ui" } : { defaultValue: "kind-ui/agent-ui" }}
        onValueChange={(value: string, details: ChangeDetails<string>) => {
          record("value")(value, details);
          if (refusing) details.cancel();
        }}
        onAction={(id: string, details: ChangeDetails<string>) => {
          record("action")(id, details);
          if (refusing) details.cancel();
        }}
        motion={variant === "reduced" ? "reduced" : undefined}
        presentation={variant === "sheet" ? "sheet" : undefined}
      /><span id="beside">Beside</span>
    </div>
  </div>
{/if}
