---
"@kind-ui/agent-ui": minor
---

Defer to an app's own notification, keybinding and test systems. Toaster draws a host toast manager's toasts through a `ToastSource`, and Thread List raises its toasts through any `ToastAdapter` (`add`, `update`, `close`, `promise`). Thread Search, Conversation Search, Sidebar and Shortcuts Sheet take `shortcut={false}` or a `ShortcutBinding` that registers the command in the app's keymap, and Shortcuts Sheet takes `registered={false}` to list only the rows it's given. The new `@kind-ui/agent-ui/testing` entry opens a composer's `@` and `/` menus and picks items in end-to-end tests.
