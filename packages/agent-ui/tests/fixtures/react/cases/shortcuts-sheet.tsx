import { useEffect } from "react";
import { ShortcutsSheet } from "../../../../src/react/shortcuts-sheet.js";
import { registerPageShortcut, sheetGroupLabels, sheetItems } from "../../shared/shell-keys.js";

function Page({ empty }: { empty?: boolean }) {
  useEffect(() => (empty ? undefined : registerPageShortcut()), [empty]);
  return (
    <div className="p-6">
      <ShortcutsSheet
        id="sheet"
        shortcut={empty ? undefined : "?"}
        items={empty ? [] : sheetItems}
        groupLabels={sheetGroupLabels}
      />
    </div>
  );
}

export const cases = { all: () => <Page />, empty: () => <Page empty /> };
