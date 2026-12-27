import { defineShortcutsSheet } from "../../../../src/web/shortcuts-sheet.js";
import { registerPageShortcut, sheetGroupLabels, sheetItems } from "../../shared/shell-keys.js";

const page =
  (empty = false) =>
  (root: HTMLElement) => {
    defineShortcutsSheet();
    if (!empty) registerPageShortcut();
    const wrapper = document.createElement("div");
    wrapper.className = "p-6";
    const sheet = document.createElement("kind-shortcuts-sheet");
    sheet.id = "sheet";
    if (!empty) sheet.shortcut = "?";
    sheet.items = empty ? [] : sheetItems;
    sheet.groupLabels = sheetGroupLabels;
    wrapper.append(sheet);
    root.append(wrapper);
  };

export const cases = {
  all: page(),
  empty: page(true),
  triggerless(root: HTMLElement) {
    defineShortcutsSheet();
    root.innerHTML = `<div class="flex gap-4">
      <span id="before-sheet">Before</span>
      <kind-shortcuts-sheet id="sheet" shortcut="?">
        <kind-shortcuts-sheet-backdrop hidden></kind-shortcuts-sheet-backdrop>
        <kind-shortcuts-sheet-content hidden>
          <kind-shortcuts-sheet-title><h2></h2></kind-shortcuts-sheet-title>
        </kind-shortcuts-sheet-content>
      </kind-shortcuts-sheet>
      <span id="after-sheet">After</span>
    </div>`;
  },
};
