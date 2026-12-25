import { defineKbd } from "../../../../src/web/kbd.js";

export const cases = {
  all: (root: HTMLElement) => {
    defineKbd();
    root.innerHTML = `<p class="p-6">Press <kind-kbd id="search" keys="mod+k"></kind-kbd> to search, <kind-kbd id="help" keys="?"></kind-kbd> for help, or <kind-kbd id="written">Esc</kind-kbd> to close.</p>`;
  },
};
