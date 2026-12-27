---
"@kind-ui/agent-ui": minor
---

Picker can back a command palette. `popup="dialog"` opens it in a modal dialog with `PickerBackdrop`, and it works without a trigger, with `finalFocus` saying where focus goes as it closes. `onSelect` runs a row as a command instead of choosing it. Items gain `shortcut` (a key chip and `aria-keyshortcuts`), `checked` (a toggle) and `closeOnSelect`, and the picker takes `closeOnSelect`, `emptyItems` for recents, and host-driven search through `filter={false}`, `query`, `onQueryChange` and `status`. Lists over 100 rows without pages render only the rows near view, with code Picker loads the first time a list grows that long. Web adds `can-select` and the `pickerselect` and `pickerquerychange` events.
