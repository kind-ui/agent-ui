import type { MotionMode } from "@kind-ui/agent-ui/core";
import { registerShortcut } from "@ui-sdk/core/shortcuts";
import { createSignal, onSettled } from "solid-js";
import { Picker, PickerBackdrop, PickerContent } from "../../../../src/solid/picker.js";
import { expose } from "../../shared/expose.js";
import { paletteHost, paletteItems, paletteRecents } from "../../shared/palette.js";
import { pickerHost, placeActions, places } from "../../shared/picker.js";

const { host, record } = pickerHost();

function Page(props: { motion?: MotionMode; refusing?: boolean; presentation?: "sheet" }) {
  onSettled(() => expose({ kindHost: host }));
  return (
    <div class="flex flex-col gap-4 p-6">
      <p id="above">Above</p>
      <div class="flex items-center gap-2">
        <Picker
          id="picker"
          label="Work in"
          items={places}
          actions={placeActions}
          {...(props.refusing ? { value: "kind-ui/agent-ui" } : { defaultValue: "kind-ui/agent-ui" })}
          onValueChange={(value, details) => {
            record("value")(value, details);
            if (props.refusing) details.cancel();
          }}
          onAction={(id, details) => {
            record("action")(id, details);
            if (props.refusing) details.cancel();
          }}
          motion={props.motion}
          presentation={props.presentation}
        />
        <span id="beside">Beside</span>
      </div>
    </div>
  );
}

/** A picker whose items have no icons and nothing chosen. */
function Plain() {
  return (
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
  );
}

/** A command palette: no trigger, opened by Mod+K, focus back to the editor as it closes. */
function Palette() {
  const palette = paletteHost();
  const [open, setOpen] = createSignal(false);
  const [wrap, setWrap] = createSignal(false);
  onSettled(() => {
    expose({ kindHost: palette.host });
    return registerShortcut("mod+k", () => setOpen(true), { description: "Command palette" });
  });
  return (
    <div class="p-6">
      <input id="editor" aria-label="Editor" />
      <button type="button" id="elsewhere">
        Elsewhere
      </button>
      <Picker
        id="palette"
        label="Command palette"
        placeholder="Type a command…"
        popup="dialog"
        items={paletteItems(wrap())}
        emptyItems={paletteRecents}
        open={open()}
        onOpenChange={setOpen}
        onSelect={(value, details) => {
          palette.record(value, details);
          if (value === "wrap") setWrap(!wrap());
        }}
      >
        <PickerBackdrop />
        <PickerContent finalFocus="#editor" />
      </Picker>
    </div>
  );
}

export const cases = {
  palette: () => <Palette />,
  plain: () => <Plain />,
  all: () => <Page />,
  reduced: () => <Page motion="reduced" />,
  refusing: () => <Page refusing />,
  sheet: () => <Page presentation="sheet" />,
};
