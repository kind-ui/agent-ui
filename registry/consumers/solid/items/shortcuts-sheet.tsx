import { ShortcutsSheet } from "../components/ui/solid/shortcuts-sheet.js";

export default function ShortcutsSheetItem() {
  return <ShortcutsSheet items={[{ keys: "mod+enter", description: "Send" }]} />;
}
