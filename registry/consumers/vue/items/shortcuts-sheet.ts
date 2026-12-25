import { h } from "vue";
import { ShortcutsSheet } from "../components/ui/vue/shortcuts-sheet.js";

export default () => h(ShortcutsSheet, { items: [{ keys: "mod+enter", description: "Send" }] });
