# Agent UI: Host-Owned Containers

Agent UI supplies behavior and parts. The host may own the container, data source and strings. The bundled components remain the default for apps that don't need to supply their own.

## C1. Follow and Jump in a Host Scroller

Expose a framework-independent follow controller backed by UI SDK's stick-to-bottom behavior and Conversation's unread counter. Bind it to a plain scroll element after mount and release it on teardown. The host owns its list, item count, row keys, prepend and restore policy. It reports a count change as an append, prepend or reset; a streamed update to an existing item doesn't count as a new message. The controller exposes a subscribable snapshot (`atBottom`, `following`, `unread`), `jump()` and `pin()`, and can call the host's scroll-to-index on an explicit jump to reach a virtualized tail. It doesn't render or measure individual rows.

Conversation uses the same follow behavior without changing its `ConversationController`, row virtualization, turn anchoring, minimap or position restore. A standalone Conversation Jump takes the follow controller and can sit beside the host's viewport. It keeps the existing button behavior and accessible name. Checkpoint may take the same handle to pin the live edge after a successful restore that includes the conversation; cancelling, rejecting and restoring code alone don't move the reader.

## C2. Work Rows in a Host List

`StepGroupHeader` uses the group's disclosure behavior without rendering a panel. Pass `count` for separately rendered rows and `meta` to replace the generated summary. The host can control `open` and mount or hide its own rows in `onOpenChange`. No virtualizer or internal panel is required, and the trigger doesn't point to a nonexistent panel. Existing groups retain their panel and defaults.

Step, Tool and Terminal can opt into `lazy`. A closed step doesn't mount its content until its first accepted open, including an initial, controlled or automatic open. Once mounted, it stays mounted on close, preserving local state and find-in-page behavior. Before first open, there is no content for find in page. In Web Components, host content that needs deferred creation is supplied inside a native `<template>`; a custom element can't prevent its caller from creating already-rendered children. Tool approvals and other controls outside the panel aren't deferred.

Terminal distinguishes a loading fetch, a failed fetch, and a truncated result from the command's exit status. It doesn't fetch output itself. Loading and failure have text; truncation keeps the available output visible and copyable. Without a new option, the terminal behaves as before.

## Follow-Ups

- **C3. Lists (P1):** Thread List, Thread Search and File Tree work with a bounded list height. For hosts that need one outer scroller, let list components take a `scrollElement` or `getScrollElement` and an `estimateSize` for variable row heights.
- **C4. Composer:** first add an imperative handle to insert text at the caret or end, focus at a position and read the caret. Let `ComposerAttachments` take host-owned `items`, `onRemove` and `onRetry`, and allow sending those attachments without text. After that, provide standalone Send, Stop and Queue controls and let hosts register token kinds and triggers (`char`, `kind`, `search`, `render`). Document composing around a host editor; don't ship editor-specific adapters.
- **C5. Toasts and shortcuts:** define a toast adapter with `add`, `update`, `close` and `promise`, and let Toaster render the host's items. Every built-in shortcut should accept `false` or a host binding; Shortcuts Sheet should accept the host's rows.

## Acceptance

Keep the existing examples and APIs working across React, Vue, Svelte, Solid and Web Components. Verify following, release on scroll away, unread counts and cleanup with a host scroller; ensure standalone controls work without a Conversation root. Verify that a header controls external rows and that lazy content mounts once, including with automatic opening. Exercise terminal fetch states independently of the command status. Reuse UI SDK bindings and keep the existing bundle and streaming budgets.
