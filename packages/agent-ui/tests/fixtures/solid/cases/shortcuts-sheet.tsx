import { onSettled } from "solid-js";
import { ShortcutsSheet } from "../../../../src/solid/shortcuts-sheet.js";
import { registerPageShortcut, sheetGroupLabels, sheetItems } from "../../shared/shell-keys.js";

function Page(props: { empty?: boolean }) {
  onSettled(() => {
    if (props.empty) return;
    return registerPageShortcut();
  });
  return (
    <div class="p-6">
      <ShortcutsSheet
        id="sheet"
        shortcut={props.empty ? undefined : "?"}
        items={props.empty ? [] : sheetItems}
        groupLabels={sheetGroupLabels}
      />
    </div>
  );
}

export const cases = { all: () => <Page />, empty: () => <Page empty /> };
