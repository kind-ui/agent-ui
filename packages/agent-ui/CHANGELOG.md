# @kind-ui/agent-ui

## 0.13.1

### Patch Changes

- 9dcffff: Fix example code resolution when another site mounts the docs as a Fumadocs workspace.

## 0.13.0

### Minor Changes

- 363ed1d: Add experimental ACP transport and chat entries for direct connections to coding agents. The chat captures plans, approvals, diffs, terminal references and subagent updates. Edit and Regenerate open a new session for the first prompt and use an advertised session fork for later ones, never replaying past prompts. The ACP SDK is an optional peer.
- ca6d760: Run a sole enabled Add Menu action from the trigger without opening a popup.
- feb3dac: Add an experimental coding-agent adapter at `@kind-ui/agent-ui/adapters/ai-sdk/experimental/agent`. `agentUIStream` passes a `HarnessAgent` turn's `fullStream` through the AI SDK's own UI message conversion and keeps the `raw` events an extra knows as `data-*` parts in place: `acp()` for plans, context usage and terminal status, `codex()` for subagents, and `claudeCode()` for task progress and the permission mode. Experimental subpaths are outside semver.
- 818c147: Components that show past agent work. Confirmation takes `readOnly` to show a past decision without its choices, a byline from the decision's `by` and `at`, `disabled` with `disabledReason` for a request no one here can answer, and a `reason` on a host decision option, which asks for feedback before it sends. Question takes `answeredBy` and `answeredAt`, `disabled` and `disabledReason`, a `preview` on each option, and a controlled `step` with `defaultStep` and `onStepChange`. Notice and Guardrail Notice take `compact`, which shows only the body inside a row that has its own title. Tool takes `resultKind`, and `ToolResults` (`registerToolResult` on Web Components) renders a kind's results your way, like a web search's through Sources. Subagent takes `href` or `onOpen` for its own view, `progress`, `model` and `attention`. A Task without `TaskTrigger` is named by its `label`.
- ca6d760: Give attachment chips a custom icon, status text, and an item-level open action.
- c46dd32: Give Checkpoint custom restore choices with `restoreChoices` and receive the chosen ID in `onRestore`. Use `restoring` to keep the dialog busy when the host tracks completion without a promise. Built-in scopes and their callbacks still work as before.
- 9744b64: Picker can back a command palette. `popup="dialog"` opens it in a modal dialog with `PickerBackdrop`, and it works without a trigger, with `finalFocus` saying where focus goes as it closes. `onSelect` runs a row as a command instead of choosing it. Items gain `shortcut` (a key chip and `aria-keyshortcuts`), `checked` (a toggle) and `closeOnSelect`, and the picker takes `closeOnSelect`, `emptyItems` for recents, and host-driven search through `filter={false}`, `query`, `onQueryChange` and `status`. Lists over 100 rows without pages render only the rows near the viewport. Picker loads the virtualization code the first time a list grows that long. Web adds `can-select` and the `pickerselect` and `pickerquerychange` events.
- 3d1cf92: Add a Composer editor controller, host-managed attachments and attachment-only sends across all five renderers. Customize Send and Stop without their default icons, and type a mention search before choosing its category.
- 9d73674: Connect host-owned editors to Composer for sending, stopping and trigger suggestions. Composer also supports controlled draft stashing and held follow-ups, custom send-menu shortcuts, and a full-width host grid area.
- a8e9649: Add custom Composer triggers with host callbacks, customizable suggestion rows, and per-kind token renderers.
- 989b654: Observe the first and last visible rows in Conversation or a host-owned scroller, including their keys and indices. Reports exclude overscan and are coalesced to one per frame.
- ca6d760: Let hosts disable Dictation's microphone button and show a cancelable loading phase while their microphone starts.
- c248741: Add inline review comments to Diff. Pass `threads` to show comment threads under the lines they're on, old or new side, and `onComment` to let a person comment on a line or a range of lines, or reply, from a composer that keeps its draft until your promise resolves. `onResolve` offers Resolve and Reopen, resolved threads fold to their title, and a thread whose line left the diff shows as outdated. The lines' comment buttons are one Tab stop with arrow keys, and agents get `comment`, `reply`, `resolve` and `reopen`. A Diff without `threads` or `onComment` loads none of the comment code.
- 3e4ffe6: Show counts and load changes per file in Diff. Accept structured hunks, compose host actions in the file header, and support file comments, Markdown bodies, editing, deleting, and host-owned comment editors in all five layers. Diff reads the words for these from `messages.diff` and its `labels`.
- 13bc3f9: Diff: a `patch` or `hunks` beside the file's full text (`after` or `before`) folds the lines between and after its changes, so a reader can open the whole file. `controller.reveal(pathOrId, line?, side?)` opens a file and scrolls to a line, `controller.startComment(...)` opens the composer there, and `pressFileComment` is public. Files take an `id`, handed back with Keep, Undo and comment drafts. The `scroller` option lets a page's own scroller scroll the files, which still draw only the rows in view. A row offering only Keep or only Undo keeps room for one button (`--kind-diff-action-width`), and a file's header actions share its row's hover fill.
- 3996552: File Tree takes `compactFolders`, which joins a chain of single folders into one row; `loadChildren`, which loads an empty folder's entries the first time it opens, through UI SDK Tree's own lazy loading; and `revealSelected`, which opens the folders around a new selection and scrolls it into view. Its api gains `reveal(path?, { focus })`. Change Review takes `summaryOnly`, which shows only its header line, with no Review button and no files.
- 2adca32: Follow a host-owned message scroller with a standalone Jump button and pin it after checkpoint restore. Render Step Group headers without a panel, mount Step, Tool and Terminal content on first open, and show Terminal loading, error and truncated output states.
- 794310e: Defer to an app's own notification, keybinding and test systems. Toaster draws a host toast manager's toasts through a `ToastSource`, and Thread List raises its toasts through any `ToastAdapter` (`add`, `update`, `close`, `promise`). Thread Search, Conversation Search, Sidebar and Shortcuts Sheet take `shortcut={false}` or a `ShortcutBinding` that registers the command in the app's keymap, and Shortcuts Sheet takes `registered={false}` to list only the rows it's given. The new `@kind-ui/agent-ui/testing` entry opens a composer's `@` and `/` menus and picks items in end-to-end tests.
- 64f3406: Support host-owned virtualized timelines with observe-only following, index-based minimap marks and host search results.
- c2414ea: Work rows open and close faster and start moving in the frame after the press. Their content now animates over the new `--kind-duration-disclosure` (150 ms) and `--kind-ease-disclosure` tokens instead of the 280 ms panel token, and `--kind-duration-disclosure: 0ms` turns the motion off at full motion. A row whose `motion` is left out now follows the nearest `data-kind-motion` attribute around it, which Conversation's `motion` and a row's own `motion` write, so one setting reaches every nested work row, inside shadow roots too.
  
  Pages also stop restyling the whole document on every inline style write. A Reasoning Effort rule tested an inline style inside `:has()`, so each Scroll Area measurement in a row's first open restyled the page, giving a frame of 50 ms or more.
- b03436e: Add footer notes and managed rows with lock reasons to Settings Menu and Model Control. Effort and context window options can also explain why they're unavailable.
  Model Control shows muted effort text beside the model name and can display a custom effort label without adding it to the menu.
- 9fc7914: Choose multiple models in Model Selector without closing the popup and distinguish models that share an ID across providers. Model Selector also exports `ModelSelectorNote` and shows host-supplied capability text.
  
  Give an unavailable model, approval mode, question option, or checkpoint restore a `disabledReason` so people can see why it can't be used.
- c46dd32: Model Control now supports opening a specific submenu, keyboard shortcut hints, default trigger attributes, model harness badges, and per-model settings for running more than one model. The core entry also exports `modelFamily` for resolving a model slug.
- ca6d760: Let hosts disable Send now per Queue item without blocking other queued items.
- 9ebd0f2: Add opt-in held follow-ups through a docked Queue and an in-memory draft stash across all five Composer renderers.
- f9fdc03: Let Tool result renderers own the entire output section, and add Tool detail and title-link parts. Add a Confirmation body part, overflow for custom choices, and choices that can keep the request open. Export `foldApprovals` and use it to keep ACP tool decisions attached to completed calls.
- f4ec500: Add Review Thread, a thread of review comments that isn't tied to a diff line, for discussing a plan, a whole file or a run's result. It replies, edits, deletes and resolves as Diff's line threads do, and Diff now draws its threads' status, buttons and composer keys from the same shared base, so both read alike. Its words live under `messages.reviewThread`. It ships in React, Vue, Svelte, Solid and Web Components (`<kind-review-thread>`), and as the `review-thread` registry item.
- 6654a53: Sidebar no longer mounts its panel again when the window crosses `overlayBelow`. On narrow screens the panel becomes a modal dialog where it stands, instead of moving into a UI SDK Drawer, so its scroll position, focus and anything typed in it stay. It still slides in from its side and closes on Escape, a press outside it or a swipe toward its edge (reason `drag`). The dialog's code loads the first time the window is narrow, so a sidebar that's only ever beside the page doesn't load it.
  
  **Breaking:** `SidebarPanelState` no longer has `drawer` or `drawerContent`, the `sidebar` registry item no longer installs `internal-drawer`, and the panel renders a `section` rather than an `aside` in React, Vue, Svelte and Solid (ARIA allows an `aside` no `dialog` role), with the same `complementary` role beside the page. Migration: a custom `SidebarPanel` `render` that wrapped the panel in a Drawer from those keys renders the panel itself; it's the dialog under `overlayBelow` (`overlay` in the same state). A stylesheet that selected the panel as `aside` selects `[data-sidebar-part="panel"]`.
- 5cea2a5: Sidebar: `onLayoutChange(layout, details)` reports each width change and can cancel it; a double-click on the open panel's handle gives it back `resetSize` (its `defaultSize` unless set), and so does `resetSize()` on a `createSidebarController()` handle, the Web Components element's `api` and agents; a new `minSize` or `maxSize` fits the open panel into its bounds; `--kind-sidebar-inset` and `--kind-sidebar-offset` fit the panel and drawer around app chrome, and `--kind-sidebar-grab` widens a closed panel's handle. On Web Components, layout changes fire `sidebarlayoutchange`.
- 5fb6c34: Smaller slots and modes for apps that already own their layout:
  
  - Step Group takes `controls`, the IDs of rows you render elsewhere, like in a list your app virtualizes. Its trigger's `aria-controls` names them beside the group's content, which holds only the children you pass (nothing, for a header alone), and the group won't fold while focus or a selection is in either.
  - Plan takes `collapsible={false}` for a plan that always shows its steps: a new `PlanHeader` holds the icon, title and meta in the trigger's place, and the plan refuses to close.
  - Checkpoint takes `unavailableScopes`, the scopes this checkpoint can't restore with why. Their radios are disabled with the reason under the label, and the dialog starts on one that can be restored.
  - Dictation takes `phase` with `onPhaseChange` for apps that record and transcribe themselves: its buttons ask for a phase rather than running a `source`, and `level` and `interim` feed the waveform and the words heard. With a `source`, `onPhaseChange` reports each change too. Web Components fire `phasechange`.
  - Typing Indicator's dots loop in CSS, with no script running, and `--kind-dot-flow: none` on any ancestor holds them still.
- 479aed8: Thread List can fold its groups, show a leading icon and meta chips, and take your own row actions:
  
  - `collapsibleGroups` turns each heading into a `ThreadListGroupToggle` with `aria-expanded` and `aria-controls`. A folded group's chats leave the list, so the arrow keys skip them. Folding is controlled through `collapsedGroups` and `onCollapsedGroupsChange`, or left uncontrolled with `defaultCollapsedGroups`. Agents get `toggleGroup`.
  - `Thread.icon` (an image URL, drawn by `ThreadListRowIcon`) and `Thread.meta` (chips drawn by `ThreadListMeta`).
  - `rowActions` add items to every row's menu, before Delete. Choosing one calls `onRowAction(id, threadId, details)`; on Web Components it fires `rowaction`, with `detail.value` and `detail.threadId`. Agents get `rowAction`.
  - `threadListRowAttrs(state)` gives a custom row the same `data-*` attributes as the default rows.
  
  `view="archived"` now groups archived chats by their `group`. With `onDelete` or `rowActions`, archived rows get a menu holding Unarchive, those actions and Delete, in place of the Unarchive button alone.
- d235981: Find your way through a long chat. Conversation's `minimap` draws the whole conversation beside the scrollbar, each turn marked and the part in view shown, and a press or a drag on it moves there; `ConversationMarks` renders it, and `ConversationMinimap` is its part. Step Group's `titleStyle: "time"` titles finished work by how long it took, "Worked for 2 min 5 sec" with "14 steps", and `ChatConversation`'s `group` takes it. `ChatConversation`'s `rewind` puts a checkpoint above each message the person sent, whose Restore takes the chat back to before it through the new `actions.rewind(messageId)` and gives its text back to the composer. Checkpoint takes `restoreText`, which a restore that brings the conversation back puts in the composer beside it.
- 64471d4: Tool results can now replace or hide a call's input. `ToolResults` takes `inputs`, renderers by kind or `false` to leave that kind's input out; Tool takes `inputHidden`; Web Components add `registerToolInput`. A `"file-change"` result kind shows each file's path, its added and removed line counts and its diff, through `ToolFileChanges` (`renderToolFileChanges` on Web Components). Rows a host draws itself can match work rows with `data-kind-step-row` and the new `--kind-step-row-gap`, `--kind-step-row-padding-block` and `--kind-step-row-padding-inline` tokens.
- 4381134: Translate components' words. Set `messages` (a `locale` and each component's words, with plural forms and `{name}` placeholders) once through `MessagesProvider` in React, Vue and Solid, `setMessages` in Svelte, or `provideMessages` for Web Components, and override words on one component with `labels`. Code Block, Markdown, Markdown Table, Connection Status, Notice and Guardrail Notice read them first; Connection Status's `labels.countdown` function of seconds keeps working.
- 82939d2: The turn rail from `turnMarks` is now a short, centered stack of ticks at the conversation's edge rather than a full-height column. The current turn's tick is wider and brighter, ticks widen near the pointer, and a long thread shows a window of ticks around the current turn. Hover or focus a tick, or a turn in the Conversation minimap, to preview its first line, an excerpt and when it was sent, then press Enter or click to jump. `turnPreview` can return a `time`, and `ChatConversation` fills it in from each message's `createdAt`. New tokens set the ticks' size, spacing and colors. Use `FollowMinimap` with a host-owned scroller and supply your own turn positions and previews.
- c1bee94: Localize Picker, Model Selector, Thread Search, Terminal, File Tree, Share Dialog and Shortcuts Sheet through `messages` and `labels`, and export every catalog's defaults. Message takes `hourCycle` and `timeZone: "local"`, and `delivery` gains `"unread"` and `"cancelled"`. `configureClipboard` sets the page's clipboard writer and hears failed copies, and Markdown Table takes `formats` of its own.
- 9787a61: App shell polish. Notice and Guardrail Notice take `heading` for a title of your own without `label`, and `icon` for their own mark. Context Meter takes `block` to fill its row. Toaster takes `content` for each toast's own text and `onRemove` once a toast has left the page. Picker, Model Selector and Thread Search take `highlight`, `onHighlightChange` and `autoHighlight`, a footer action takes `disabled`, and `PickerList` takes `searchStart`, `searchEnd`, `beforeList`, `footer` and `searchProps`.
- d67d373: Timeline polish. Reasoning takes `lazy`, Step takes `static` for a row that doesn't open, and Thinking Indicator takes children for its own icon or label. Step Group exports `StepGroupHeaderTrigger`, `StepGroupHeaderIcon`, `StepGroupHeaderTitle` and `StepGroupHeaderMeta`. Plan takes a Markdown `body`, and Subagent an `avatar` element beside its elapsed time. Code Block takes a controlled `showCode`, header `actions` and `bounded={false}`. Markdown's `components` take `heading`, `list` and `table`, and a Markdown root trims the outer margins of its first and last element, a host's own included. Running spinners and dots pause while out of view (`data-kind-offscreen`).

### Patch Changes

- 5cdff5f: Keep Composer suggestions on one line and scroll long lists within a viewport-aware popup. Customize the width and height caps with CSS properties.
- 73b80d9: Conversation no longer takes focus from a component inside a row that moves focus itself: Escape in a Change Review returns focus to Review again, and Undo all moves it to Cancel.
- b336687: Let scrollable parts honor the host's tab index and let Conversation return focus to a host control when a focused row or button disappears. Opening Tool and Terminal no longer updates layout during resize notification delivery. MarkdownTable puts copy actions above the column headings so they don't cover the table on narrow screens.
- 42c97bd: Conversation Search finds the matches in a long message in time that grows with its length, not with its length times its matches.
- f39ce8a: Update dependencies.
  
  - The optional generative UI peers are now ranges: `@a2ui/web_core` `^0.19.0` and `@a2ui/agent` `^0.4.1` (were exactly 0.18.0 and 0.4.0), so a patch release of either installs beside Agent UI instead of failing with `ERESOLVE`. Hosts of the `experimental/genui` subpaths move to the 0.19 pair.
  - The optional `mermaid` peer also accepts `^13.0.0`.
  - Runtime dependencies: `diff` 10.0.1, `katex` 0.19.4, `marked` 18.4.4 (GFM table and emphasis fixes) and `remend` 1.5.3.
  - Svelte registry items use declaration tags (`{const x = $derived(…)}`) instead of the deprecated `{@const}`, so they need Svelte 5.56 or later.
- 1e664cc: Preview Frame shows an empty state without a source and keeps the frame visible and usable when the browser doesn't report a load. Tool Frame no longer reports that it's loading without an app, and Generated Image doesn't wait for a missing image URL. Attachment chips use a file icon until their thumbnail is visible. Code Block shows the current source while a changed diagram renders and announces when it falls back to that source.
- 03c09fd: Localize toast dismissal, earlier conversation history, and Diff through the shared message catalog. Resolved Questions now show custom choice answers and file names passed through `submittedAttachments`.
- 21cc7a3: `createChatBranches().snapshot()` no longer overflows the stack on a chat with thousands of messages.
- e0ad835: Long tables, lists and code blocks take much less work to stream: Markdown parses only the last row, item or line of the block being written, not the whole block on every chunk. The engine's `stats()` also counts the characters it parsed.
- 3d25afc: Window large Data Tables without links while preserving full-table sort, copy and accessible row positions. Keep keyboard focus on a link when its row moves after sorting.
- c12dde1: Move inline default render functions out of React component parameters so the React Compiler can optimize registry sources without the `lowerReorderableExpression` bailout. Rendering and public props are unchanged.
- c6aaead: Keep the reader's place when older messages are added above with `controller.prepend()` on Web Components. A selection a streamed redraw collapses now comes back without the line break before it, also when the conversation isn't virtualized. A live Transcript follows segments added at its end while the reader is there, and stops once they scroll up.
- 0004f27: Type-check React and Web Components registry copies with TypeScript's `exactOptionalPropertyTypes`. Allow shadcn to install React, Web Components, Vue and Solid items into a custom directory with `--path`.
  
  Render relative Markdown links as text instead of navigating the host page. Custom link renderers still receive the original target, and relative images are unchanged. Stack traces omit diagnostics after the last frame, and a Shortcuts Sheet without a trigger takes no layout space.
- b3ea303: Make Subagent preview cards easier to scan: the medium-weight title and the muted status · model · workspace now share one line, with the summary clamped below.
- 5338fc1: Terminal shows the new lines when its output is replaced by one with as many lines, and no longer shows the text of a window title or link whose escape arrives cut short while output streams.
- 65ef10e: Terminal updates faster when you cap its scrollback: dropping whole lines from the start of `output` as you add to its end now keeps the lines it already read instead of reading the whole output again.
- 5a32a11: Web Components Tool: an input renderer that draws a Code Block keeps its own code and label.
- 1d1a230: Web Components Tool: an input renderer now replaces the input's heading and code block, and a hidden input holds nothing, as in React.

## 0.12.0

### Breaking changes and migration

- **Diff and Change Review (#296):** The 2,000-row cap is gone. Long diffs render a window of rows automatically. Remove `DiffShowAll`, `<kind-diff-show-all>`, `api.showAll()` and reads of `DiffFileView.hidden`; there is no replacement to call. Custom table renderers should switch on `DiffTableRow.kind` (`change`, `line` or `pair`), read columns as `{ key, name }`, and use `DiffLineView.pieces` for word marks instead of `DiffRow.words`. Custom highlighters still return a flat token array, but receive batches of visible lines (up to 600) instead of the whole file.
- **Generative UI imports (#295):** Replace the old subpaths below. There are no aliases. All paths are relative to `@kind-ui/agent-ui`. Generative UI is experimental and outside semver; these entries may change or be removed in a minor release.

  | Old | New |
  | --- | --- |
  | `/genui` | `/experimental/genui` |
  | `/genui/surface` | `/experimental/genui/surface` |
  | `/genui/kind` | `/experimental/genui/kind` |
  | `/genui/data-table` | `/experimental/genui/data-table` |
  | `/genui/facts` | `/experimental/genui/facts` |
  | `/adapters/ai-sdk/genui/server` | `/adapters/ai-sdk/experimental/genui/server` |
  | `surfaceAction`, `surfaceState` and `data-a2ui` types from `/adapters/ai-sdk` | `/adapters/ai-sdk/experimental/genui` |

### Minor Changes

- **Diff and Change Review (#296):** Add split view, line wrapping and whitespace controls (`view`, `defaultView`, `onViewChange`, `DiffPair` and `DiffTools`). Large `before`/`after` comparisons stay responsive; approximate diffs offer Keep and Undo at file level only.
- **Agent work (#301):** Running Step, Tool and Subagent rows show elapsed time. Tool keeps long commands compact and shows structured file matches. Step Group can virtualize its rows; Terminal can resize and restore its output height. Confirmation supports custom choices, and Question can show one question at a time with numbered choices and progress. Subagent Panel shows child status and previews; `childApprovals` lets a parent chat show and answer requests in the owning child chat.
- **Conversation (#302):** Selected text stays mounted during streaming and pauses automatic following. `turnMarks` adds a keyboard-accessible turn rail. `announceActivity` announces responses without repeating send, stop or failure feedback. Notices can copy explicitly shareable error details. Markdown detects text direction per block; code stays left to right.
- **Composer and Queue (#300):** Limit visible prompt characters without losing edits, preview suggestions that Tab inserts without sending, and opt in to replacing supported pasted credentials with redaction chips. A docked Queue shows the take-back shortcut on the last item's Edit button.
- **Markdown (#294, #298):** Customize links, images, inline code and code blocks through `components` or `ChatConversation`'s `markdownComponents`. Search can reveal matches inside collapsible `<details>`; other raw HTML stays text. Markdown Table copies Markdown, CSV or HTML. The optional `highlight/shiki` entry loads the highlighter and grammars on demand, reuses highlighting for completed lines, and follows the theme.
- **Media (#303):** Preview Frame, Tool Frame and Code Block diagrams support full screen and zoom. Custom frame layouts wrap their parts in the `Surface` part. Tool Frame asks before granting an app's full-screen request. Failed diagrams offer Retry; attachments show a video thumbnail and suppress repeated Retry requests until the item changes.
- **Thread List and Toast (#299):** Add `Toaster` in all five layers with `toast` and `createToaster`. Thread List can undo archives, reorder pinned chats, preview threads on hover and notify readers about approvals, questions, finishes and failures in background chats.
- **Model Selector (#293):** Add favorites, recents, optional storage and a provider filter. Flat lists above 100 models virtualize their rows.
- **Shortcuts and speech (#304):** Add Kbd, Shortcuts Sheet and Read Aloud in all five layers. The sheet lists active registered shortcuts and custom items. Read Aloud supports browser and server audio, with pause and speed controls where supported; Message and Read Aloud share one playback at a time.

### Experimental

- **A2UI v1.0 (#287–#291, #297):** Render streamed surfaces with the basic blocks in React and Web Components. The processor supports data bindings, actions, checks and a URL policy. Surfaces adapt to narrow layouts and can make past turns read-only. The Kind catalog adds sortable Data Table and Facts blocks, also available standalone in all five layers.
- **AI SDK integration (#291):** `genui()` provides the prompt, validates streamed blocks into `data-a2ui` parts, and converts surfaces and actions back into model history. The client helpers connect actions and read-only state to the chat. The package includes the Kind catalog authoring skill. Install the optional peer `@a2ui/web_core@0.18.0` for the runtime and `@a2ui/agent@0.4.0` as well for the Node server entry.

### Documentation

- The component sidebar groups related pages, with generative UI under Experimental (#295, #306).

## 0.11.0

### Upgrade notes

- **Breaking, `view.usage(chat)`** returns `{ context, thread, cost?, currency }` (`ChatUsage`) instead of the newest answer's `TokenUsage`. Read `.context` for the old value.
- **Wider unions.** A `switch` over these that must be exhaustive needs the new cases: `Question.kind` gains `"number"`, `"boolean"` and `"secret"`; `AttachmentItem.error` and `ComposerAttachment.error` gain `"upload"`; `MdNode.type` gains `"math"`; `QuestionState.pressed` gains `"cancel"`; `ComposerValueChangeReason` gains `"upload"`; `MotionPreset` gains `"pop"`. Composer's `mentions` can now hold categories (`ComposerMentionCategory`), so code that reads `state.mentions` should check for `items`.
- **`ChatConversation` renders only the messages in view** by default. Pass `virtualize={false}` to render every message. On Web Components, write `virtualize` on the `kind-conversation` to get the same.
- **New `ChatConversation` defaults**, each with an opt-out:
  - A person's message rises to the top of the view as its answer streams in below (`anchorTurns={false}`).
  - `mod+f` opens a search over the chat (`search={false}` leaves it to the browser).
  - Each chat reopens where the reader left it (`positionKey={false}`).
  - A turn that changed files ends with a Changes row (`changes={false}`).
- **`ChatConversation`'s Copy** writes an answer's plain text, and a new More menu on every settled message copies or downloads the Markdown, or downloads the whole chat. The menu shows even with `copy={false}`.
- **Message's toolbar** keeps 0.10's behavior by default (`actionsVisibility="last"`): on a pointer that hovers, it shows on the last message and on the others while hovered or focused. On Web Components, earlier messages' toolbars now hide as they do in the other layers. Pass `actionsVisibility="always"` to always show it.
- **`ChatComposer`** focuses the prompt as it opens and takes a paste made anywhere on the page (`focusOnOpen` and `focusOnPaste`, off by default on Composer itself).
- **New subpaths:** `@kind-ui/agent-ui/adapters/ai-sdk/usage` (server only), `@kind-ui/agent-ui/markdown/math` and `@kind-ui/agent-ui/markdown/mermaid`. Neither Markdown subpath is in `./core`, so an app that doesn't import them doesn't bundle them.
- **New optional peer:** `mermaid` `^12.0.0`, needed only for `@kind-ui/agent-ui/markdown/mermaid`. Math brings `katex` 0.18.10 as a dependency.
- **`./core` is 28.5 KB gzip larger** (303.2 to 331.7 KB) with everything in it, mostly from the new components.
- New registry items: `change-review`, `connectors`, `preview-frame` and `tool-frame`, in every layer. Add your installed items again to pick up the changes below.

### Usage and cost

- **`usageMetadata({ prices })`** (`@kind-ui/agent-ui/adapters/ai-sdk/usage`) writes each step's usage, each request's total and cost, `createdAt` and `finishedAt` into an answer's metadata. `pricesFromGateway(models)` reads AI Gateway's prices.
- `ChatComposer`'s Context Meter fills from the last step's tokens and lists the chat's tokens and cost. Pass `contextSize` for the chosen model's window.
- `ChatConversation usage` shows each answer's tokens and cost under it ("12.3K tokens · $0.04"); `harnessTools()` turns it on. `summarizeTurn` sums every request and gains `cost`, and `useChatThreads` rows carry `usage` and `cost`.

### Long threads

- A chat of 1,000 messages mounts and scrolls like one of 50. Rows start at an estimate and are measured as they mount; Conversation gains `estimateRow(index)`, and server markup holds the newest rows.
- Conversation keeps the focused row, the streaming row and the current search match rendered. `controller.position()` and `controller.restore(position)`, or `positionKey` with a `positions` map, bring the reader back before the next paint, React StrictMode's second mount included.
- `onLoadEarlier` loads older messages as the reader nears the top and holds their place, with `ConversationEarlier` reading "Loading earlier messages" and "Beginning of conversation".
- `newSince` marks the first message since the reader's last visit; `ChatConversation` places it from `lastSeenId` or `lastSeenAt`.
- `turnStart(index)` anchors each turn at the top of the view.
- `controller.scrollToIndex` now jumps to a row that isn't rendered instead of scrolling smoothly to its estimate, so a search lands on a match 900 rows up. Conversation Search takes the messages' Markdown `extensions`, so highlights line up after a formula.

### Changes

- **Change Review** (new): a run's changed files in a list beside the selected file's Diff, with the run's counts, Keep all and Undo all. `]` and `[` move file to file, and only the selected file's lines render. `collapsible` folds it into one line.
- Under an answer that changed files, `ChatConversation` shows "3 files changed +12 −3" with Review, opening a Change Review of `turnChanges`. `changes={{ onKeep, onUndo, files, onReview }}` wires it to your own.
- `DiffSummary` renders its default parts when you pass no children.

### Markdown

- `math()` typesets `$…$` and `$$…$$` as MathML with KaTeX, with no stylesheet or fonts to add. Prices like `$5` stay text.
- `mermaid()` draws closed ` ```mermaid ` fences as diagrams in Code Block, with Show code, in the page's colors.
- Pass either as `extensions` to Markdown, Reasoning or `ChatConversation`. Each loads its library at the first formula or diagram.

### Sandbox frames

- **Preview Frame** (new): a page on another origin, or HTML an agent wrote, in a sandboxed frame with Reload, Open in new tab, Copy URL and phone and tablet widths. HTML runs in an opaque origin behind a strict content security policy.
- **Tool Frame** (new): an MCP Apps view (`ui://`) for a tool call. It hears the call's input and result, grows to the height it reports, and asks a person before the view calls a tool, sends a message or opens a link.

### MCP

- **Question** asks for typed answers: numbers, yes or no, email, URL, dates and secrets, each checked before Submit. A secret reaches only `onSubmit`. `onCancel` runs on Escape, and `description` shows above the questions.
- `elicitationForm(params)` and `elicitationContent(questions, answers)` turn an MCP elicitation request into Question's props and its answers into the result.
- **Connectors** (new): a composer button showing how many tools are on, opening a menu of MCP servers with a switch per tool, their status, and Sign in.

### Composer

- `ComposerControls` keeps your controls in one row and moves the ones that don't fit into "More controls".
- Mentions take categories (like Files) and `group` headings, and commands take `arguments` and `send`.
- `upload(file, { signal, onProgress })` uploads each file as it attaches, with progress on its chip, and Retry when it fails. Attachments gain `progress` and `onRetry`.
- The prompt eases its height as lines come and go, and Send grows back in where Stop was.

### Messages

- **More menu:** with `markdown`, Message offers Copy as Markdown and Download as Markdown, and `onDownloadChat` adds Download chat. Its rows are drawn the first time it opens.
- **Read aloud:** `speech` (`createSpeechSynthesis()` for the browser's voices) adds Read aloud; `ChatConversation` takes `readAloud`.
- **Follow-ups:** `ChatConversation followUps` shows suggested prompts under the last answer.
- **Editing** keeps a person's files and says what happens to the replies after it (`editNote`).
- **Tool** takes `onRetry`, offered under a failed call's error.

## 0.10.0

### Upgrade notes

- **UI SDK `0.1.0-beta.25`.** `@ui-sdk/core` moves from `0.1.0-beta.17` to `0.1.0-beta.25`, and the registry items pin `@ui-sdk/react`, `@ui-sdk/vue`, `@ui-sdk/svelte`, `@ui-sdk/solid` and `@ui-sdk/web` at the same version. Keep every `@ui-sdk/*` package on that one version, and add your installed registry items again after upgrading, since their render files call the new core. `InlineCitationApi.syncPage()` is gone: the carousel now syncs its page itself.
- **`ai` peer range is now `>=7.0.173 <8`** (was `^7.0.0`). It's still optional. If an `@ai-sdk/*` package you use pins `ai`, use the version it needs.
- **New `ai-sdk-chat` registry item** (`ai-sdk-chat`, `ai-sdk-chat-vue`, `ai-sdk-chat-svelte`, `ai-sdk-chat-solid`, `ai-sdk-chat-web`). See "AI SDK chat" below.
- **`fromChatStatus` is deprecated:** pass the chat's status to `fromUIMessages`, which applies it to the last message. `fromUIMessages` now also splits an answer the person steered into the answer, their steer and the rest, so it can return more messages than it's given.
- **Breaking, Sidebar:** its agent actions, and the `SidebarApi` getters behind them, are `expand` and `collapse` (were `open` and `close`), and `isOpen`/`setOpen` are `isExpanded`/`setExpanded` (on Web Components, `element.api`; the `open` property and `onOpenChange` are unchanged). The panel's state says `expanded`, and `open` is true only while it's a modal drawer, so custom render files read `expanded` for the panel. An open panel beside the page no longer hides the rest of the page from agents.
- **Breaking, Model Control:** Model, Effort and Context window are now rows that open a submenu, so a test or host that pressed a model or level opens Model or Effort first. Models are one list, no longer under their `group` headings, and `actions` sit at the end of the Model submenu. Your `settings` toggles come before Model. `SettingsMenuChoiceRow` and `settingsChoiceRow` lose `inline` and gain `more`, and the row id `context-window` is reserved.
- **Model marks:** in Model Control, a model without an `icon` shows its model family's mark (Claude, GPT, Gemini, Grok, MAI, Mistral); `icons={false}` turns it off. The docs examples use these marks in place of company logos.
- **Approval Mode** offers Ask first, Allow edits and Full access when you pass no `modes` (`APPROVAL_MODES`); pass `modes={[]}` for none, as before.
- **Denser text by default:** prose is 15px, the composer's prompt 14px (16px on touch screens) and menu rows 28px. Set `data-kind-density="comfortable"` on `<html>` for 16px prose and prompt and 32px menu rows. The sizes are the new `--kind-prose-size`, `--kind-prompt-size` and `--kind-menu-row-height` tokens.
- **Agent actions that change nothing now fail** their step with "changed nothing" (for example Queue's `reorder` to an index it can't take), and agent snapshots leave out Markdown and Streaming Text, which have no name, state or actions.

### AI SDK chat

- **`ai-sdk-chat`:** pass your AI SDK chat and `ChatConversation` and `ChatComposer` render the whole conversation and composer, with Send, Stop, Retry, Approve and Deny wired to it. React and Vue take `useChat()`; Svelte takes `new Chat()`; Solid and Web Components get `createChat`, and Web Components draw into your `kind-conversation` and `kind-composer` with `bindChat`. `ChatMessageParts` renders one message's parts for your own layout.
- **Defaults, each with an opt-out:** Copy, Edit and Regenerate on settled messages, optional thumbs (`onFeedback`), each turn's work folded into one Step Group line (`group`), every version of an edited or regenerated message kept with a "2 of 3" switcher (`branches`; off with `harnessTools()`), an empty state with `starters`, and a centered reading width (`--kind-chat-max-width`). The composer keeps an unsent draft per chat, brings back sent messages on Up Arrow, takes your own `controls` and `above`, and shows a Context Meter with `contextSize` once answers carry usage in their `metadata`.
- **`createChatView`** in `@kind-ui/agent-ui/adapters/ai-sdk` does the same for your own components: it maps messages, keeps earlier messages' objects while one streams, and wires `submit`, `stop`, `retry`, `approve`, `deny`, `alwaysAllow`, `answer` and `answerError`. Retry continues a turn that failed after an approval or a tool's output, Stop marks the message "Stopped", and types flow from your `UIMessage`. `ToolCall` takes `Input` and `Output` type parameters, and `Approval` gains `requestReason`, which Confirmation shows when there's no `riskText`. A tool with a preliminary output reads as running.
- **Typed tool renderers:** `defineToolRenderers<ChatMessage>()` gives a tool its own `heading`, `output` or `render`, typed from the chat's tools. Presets `terminalTool`, `diffTool`, `planTool`, `subagentTool`, `questionTool` and `rowTool` show calls as Terminal, Diff, Plan, Subagent, Question or a single row, and `data` renders `data-*` parts. A denied or expired command in `terminalTool` reads "Denied", not an error.
- **Coding agents:** spread `harnessTools()` (from `@kind-ui/agent-ui/adapters/ai-sdk/harness`, and each `ai-sdk-chat` item) to show a `HarnessAgent`'s commands, edits, todo lists, subagents and questions with those components. `turnChanges(message, renderers)` gives one Diff file per path for a whole turn, and `summarizeTurn` reads a turn into its status, calls, time and usage.
- **Approvals:** `createApprovalRules()` and `toolApprovalWithRules()` drive AI SDK 7's `toolApproval` with Always allow, scoped to a chat or the session, and request deadlines that read "Expired before a decision".
- **Queue and steering:** with `experimental_queue: true` and `queue`, messages sent while a turn runs wait in a Queue docked in the composer. While a turn waits on an approval or a tool's output, the composer queues or keeps the draft. Pass `steer` to steer the running turn; a steer shows as the person's turn ("Steering…"), stays in place when the `steering-message` part arrives, and reads "Not sent" with Retry if the turn ends first. Composer gains `steerModes`.
- **Threads:** `useChatThreads({ store, chat })` (Web Components: `createThreads` and `bindThreads`, in `@kind-ui/agent-ui/adapters/ai-sdk/threads`) keeps many chats running over your own store, with each thread's status in a Thread List.
- **Branches:** `createChatBranches()` (in `@kind-ui/agent-ui/adapters/ai-sdk/branches`) keeps every version of a message over `setMessages`, to save beside your messages.
- **Durable runs:** `createChatConnection()` (in `@kind-ui/agent-ui/adapters/ai-sdk/connection`) wraps your transport's `fetch`, so Connection Status shows Reconnecting, Resuming and Offline, and Retry resumes a dropped stream. Its `stop` calls your stop route with the partial answer.
- **Turn settings:** `createTurnSettings` keeps a turn's model, effort and approval mode through its continuations, and `ChatComposer` shows "Applies to your next message" while a change waits.

### Components

- **Model Control:** a short menu of your toggles, then Model, Effort and Context window. Models marked `more` go in a More models submenu. New `contextWindows`, `contextWindow`, `defaultContextWindow` and `onContextWindowChange` (Web Components: `contextwindowchange`), and the agent action `setContextWindow`. `modelIcon`, `MODEL_MARKS` and `svgIconBody` are exported from `@kind-ui/agent-ui/core`.
- **Confirmation:** Always allow shows its scope in the button.
- **Diff:** `DiffFile.lineNumbers: false` hides a file's line numbers (`data-line-numbers` marks the ones that show them).
- **Message:** `branchDisabled` turns the version switcher off in place, and a user message's switcher is named "Versions". A message's text sits a paragraph apart from the tool steps beside it.
- **Menus** take the room the window leaves and scroll, their group labels start at the leading edge, and their text is `--kind-text-sm`.

### Fixes

- Markdown: a streaming link or image no longer shows raw syntax while its URL arrives (`marked` 18.4.1, `remend` 1.5.2).
- In Svelte, a component given an `id` keeps its name in agent snapshots; in Svelte and Solid, the composer's editor announces its `@` and `/` suggestions from the first render.
- A Web Components Question whose answers were recorded no longer redraws its summary without end.
- Thread List: Enter opens a thread whose row has no `href`.
- File Tree leaves out a zero count ("+8", not "+8 −0").
- A message toolbar with nothing to press no longer leaves an empty row.
- Diff no longer writes an empty `data-line` on a number cell without a number.

## 0.9.0

### Minor Changes

- e0ef36e: Show the working turn: what an agent is doing, what it needs from the person, and what it changed.
  
  - **Diff** (new): the files an agent changed, from a patch or before and after, with Keep and Undo per change, per file, or all at once. Adds the `diff` package.
  - **Step Group** (new): a turn's tool calls, commands or agents folded under one line that names the work and its most urgent status.
  - **Approvals:** Confirmation, Tool and Terminal put **Deny** before **Approve**, the primary action now last. Always allow takes a scope ("in this project"), an approval can expire, and outcomes read the same everywhere ("Always allowed `npm test` in this project", "Expired before a decision"), with denied and expired marks. `Approval.state` gains `"expired"` and `"cancelled"`, so a `switch` over it that must be exhaustive needs two more cases.
  - **Terminal** asks "Run `npm test`?" in its own header before the command runs, and says its result once.
  - **Tool** titles read as sentences: `heading`, or the AI SDK adapter's `toolTitles`, else the name in words ("Search code").
  - **Composer** steers a running turn: Enter steers, Alt+Enter queues, and Send's menu adds Stop and send. A Queue inside it docks to its top edge, with Send now, Edit and Remove on each row.
  - **Message** shows queued, steering and not-sent delivery with Withdraw and Retry, and retrying with Retry now and "Failed after N attempts". Running steps, Status and the indicators say "No update for 2 min" when a run stalls.
  - **Context Meter** breaks down what fills the window, offers Compact, and shows usage limits with their resets. **Notice** gains a reset line and ways out, for limit warnings.
  - **Thread List** groups background runs by what needs the person, and archives and unarchives threads.
  - **Checkpoint** restores the code, the conversation or both, says what will be lost, and can offer Compare.
  - **Model Selector** and **Model Control** show each model's relative cost in its row.

### Patch Changes

- 1e95d80: Development builds no longer warn that a component's `agent.actions` names a method its api lacks (Conversation, Composer, Notice, Model Selector, Message, Tool and every other component with an action offered only while available). Conversation Search's `::highlight(kind-search)` and `::highlight(kind-search-current)` rules now come with the search instead of `styles.css`, so Tailwind before 4.3.5 (Next 16's starter) no longer warns that `highlight` isn't a valid pseudo-element. A page's own `::highlight()` rules still win.

## 0.8.0

### Minor Changes

- 8a7e095: Upgrade every `@ui-sdk/*` dependency from `0.1.0-beta.1` to `0.1.0-beta.17`. `@ui-sdk/solid` now needs stable `solid-js` and `@solidjs/web` 2.0.
  
  UI SDK's agent tools are much faster: an agent sends a whole task in one `act` call. The Agents page and the `agent-ui` skill now show how to wire up `snapshot`, `act` and `query`:
  
  - `agentTools` for a model;
  - `registerTools` for WebMCP;
  - an `act` `signal` that the Composer's Stop aborts.
  
  Agent snapshots are also leaner and safer:
  
  - Attachments and Uploader let an agent name a file by its name or id, and refuse any other. Before, any step that named a component by its label failed on a page that rendered either one.
  - Sidebar no longer copies the whole panel's text into its snapshot entry. Its panel part's `data-slot` is now `kind-sidebar-heading`.
  - Checkpoint's dialog **Restore** and Thread List's dialog **Delete** carry `data-agent-confirm` only while their dialog is open. In Web Components, a closed mark would otherwise ask the person before every step on the component.

### Patch Changes

- 364a1ea: The npm README links the Agents page, counts the 56 components, and says the React items build in a default Next.js 16 app with Turbopack.
- 58f3e56: The agent-ui skill no longer tells Next.js apps to build with webpack: since 0.7.2 the registry's components import their siblings without `.js`, so Turbopack builds them as they are. It keeps a one-line note for items added before 0.7.2.

## 0.7.2

### Patch Changes

- 2ec67c5: Ship an `agent-ui` skill for coding agents that build with Agent UI. Install it with `npx skills add kind-ui/agent-ui --skill agent-ui`, or read it from the package at `node_modules/@kind-ui/agent-ui/skills/agent-ui/SKILL.md`. It covers choosing from all 56 components, installing them in each framework layer, composing a chat, tool approvals and the sidebar shell, mapping AI SDK messages, exposing actions to agents, asking the person before risky actions, and theming. The registry's setup `AGENTS.md`, the README and Get Started now point at it.
- 56a1e10: Registry items now import their sibling files without an extension (`./markdown` rather than `./markdown.js`), so a default Next.js app built with Turbopack can build components such as `composer`, `tool` and `markdown` once installed. The npm package is unchanged.

## 0.7.1

### Patch Changes

- 03352ff: Read each docs example's framework files from the docs app, not the working directory, so sites that mount these docs find them.
- bcb1656: Describe the package for npm search: a clearer description, keywords, and the docs site as its homepage. Internal registry items now have a title, a description and the `internal` category, so `shadcn search` no longer lists them blank.
- af82509: Text fields never show a focus ring, even when a page's own stylesheet sets a global `:focus-visible` outline: the composer's editor, the search fields, Thread List's rename field, Share Dialog's link and the reason boxes now keep only their caret. In forced colors they show where focus is, as Tailwind's `outline-hidden` does.

## 0.7.0

### Minor Changes

- 645608d: Vue, Svelte and Solid layers: every component, and the internal wrappers they compose, now ships as `@kind-ui` registry items for three more frameworks beside React and Web Components, rendering the same primitives with the same parts, options, state, events, agent actions, accessibility, motion and tokens.
  
  - Items are `<component>-vue`, `<component>-svelte` and `<component>-solid` (for example `@kind-ui/composer-vue`), each pinning `@kind-ui/agent-ui`, `@ui-sdk/core` and `@ui-sdk/vue`, `@ui-sdk/svelte` or `@ui-sdk/solid` at the same versions as the React and Web items. The pinned shadcn CLI installs them into a Vite app with a hand-written `components.json`; the docs show one.
  - Framework floors are UI SDK's: Vue 3.5 (Composition API), Svelte 5.33 with runes, and Solid 2 (`solid-js` and `@solidjs/web`). Solid 1 isn't supported.
  - Part and option names match React's. Controlled props and callbacks are spelled as each framework expects (`v-model:open` and `@open-change` in Vue, `bind:open` in Svelte, `open` and `onOpenChange` in Solid), composition goes through Vue's `#render` slot, Svelte's `render` snippet and Solid's `render` prop, and each docs page's API reference has a table of the spellings.
  - Agents connect with `createAgent` from `@ui-sdk/vue/agent`, `@ui-sdk/svelte/agent` or `@ui-sdk/solid/agent`.
  - The docs show every example in React, Vue, Svelte and Solid tabs, with install tabs for every layer and a new Agents page.
  - The npm package's exports are unchanged, and it still depends on no framework: the new layers ship only through the registry.

## 0.6.1

### Patch Changes

- 53608d6: Fix the Inline Citation docs link to Sources, which pointed at a missing page on sites that mount these docs.

## 0.6.0

### Minor Changes

- 78f2e43: Wave 6: Thread List, Thread Search, Sidebar, Day Separator, Connection Status, Share Dialog and Conversation Search, in React and Web Components, with their `@kind-ui` registry items and the new `internal-resizable` and `internal-drawer`. Message gains its author, time and duration, and an outcome for stopped and failed answers; Conversation gains loading, error and empty states and search marks.
  
  - `./core` exports the new primitives and their helpers and constants: `threadListPrimitive`, `threadListRows`, `threadSearchPrimitive`, `sidebarPrimitive`, `daySeparatorPrimitive`, `connectionStatusPrimitive`, `connectionStatusText`, `shareDialogPrimitive`, `SHARE_VISIBILITY_OPTIONS`, `SHARE_DIALOG_DESCRIPTIONS`, `conversationSearchPrimitive`, `searchText`, `findMatches` and `messageOutcomeText`. The package root adds the `Thread` and `MessageAuthor` types, and `Message` gains optional `author` and `error` (`{ message }`).
  - `./core` adds date helpers over `Intl`: `dayKey`, `isSameDay`, `dayLabel`, `timeLabel`, `durationLabel` ("4 sec", "1 min 12 sec"), `isContinuation`, `dateGroup` and `todayKey`, plus `threadGroups`, which puts pinned threads first, then the host's `group`s, then date groups (Today, Yesterday, Previous 7 days, Previous 30 days, each month this year, then each year). `dayLabel`, `timeLabel`, `dateGroup` and `threadGroups` take `locale`, `timeZone` (English and UTC by default) and the `now` to read from, so a server and a browser agree; `dayKey`, `isSameDay` and `todayKey` take a `timeZone`, and `durationLabel` a `locale`.
  - Thread List is a `nav` of past chats with one Tab stop: a grid of each thread's link and More button, grouped by `threadGroups` and always virtualized. One menu serves every row (Rename in place, Pin or Unpin, Share, Delete, each present with its callback), and Delete asks first in a dialog whose Delete always needs a person for an agent (`confirmDelete: false` skips it). Load more runs through `hasMore`, `status` and `onLoadMore`. Pass `now`, so server markup groups as the browser does. Its callbacks take one value and their details: `onRename(id, { title })`, `onPinChange(id, { pinned })`, `onNew(details)` and `onLoadMore(details)`.
  - Thread Search is a "Search chats" button that opens a dialog of threads, grouped as Thread List groups them, with "New chat" (`onNew(query, details)`). Choosing a thread calls `onSelect(id, details)` and closes it. While the search is empty it lists the newest 20 threads. Pass `filter={false}` and `status` to search on a server. It has no keys until you pass `shortcut`.
  - Sidebar puts a panel beside the page on UI SDK Resizable, which people resize and collapse, and turns it into a modal UI SDK Drawer under `overlayBelow` (`"(max-width: 767px)"` by default). `onOpenChange` reasons include `"handle"`, `"drag"` and `"breakpoint"`, which crossing `overlayBelow` reports. `storageKey` saves the layout, and `shortcut` (none by default) opens and closes the panel. On Web Components, the element moves the host's panel and inset into UI SDK's elements, so a `<kind-sidebar>` rendered by React isn't supported.
  - Day Separator is a heading (`level`, 3 by default) holding a `<time>` that reads Today, Yesterday or a weekday in the browser, and the date in server markup.
  - Connection Status is a pill over a Conversation for `connecting`, `reconnecting` (counting down to `retryAt`), `offline` and `resuming`. It takes no room, announces "Connection lost" and "Reconnected" once each, and offers Retry with `onRetry`.
  - Share Dialog chooses who can open a chat (Only you, Anyone with the link), asks the host for a link with `onCreateLink`, copies it, and stops sharing with `onRevoke`. It never builds a URL, and while `agentConfirm` is on (the default) every agent action on it needs a person.
  - Conversation Search is a find bar over a Conversation that also reaches the messages a virtualized one hasn't rendered. It reads each message's Markdown as it renders, paints matches with the CSS Custom Highlight API (`::highlight(kind-search)`, `::highlight(kind-search-current)`), and reports where they are through `onMarksChange`. It has no keys until you pass `shortcut`.
  - Message takes `author`, `continued`, `createdAt`, `durationSeconds`, `now`, `locale` and `timeZone`, shown in new `header`, `author`, `time` and `duration` parts, and `MessageAvatar` shows the author's image or initials when you give it no children. A message with status `"aborted"` shows "Stopped" and one with `"error"` shows its `error` option's words, in an `outcome` part with Continue (`onContinue`) and Retry (`onRetry`); each is announced once, and agents get `continue` and `retry`. Its state adds `outcome`, `outcomePending` and `errorText`: the error's words are `errorText`, not `error`, because agents read any `error` in state as a failed action. A Message without the new options renders 0.5's markup.
  - Conversation takes `status` (`"ready"`, `"loading"` or `"error"`), `error` and `onRetry`. Loading shows a skeleton and a hidden "Loading conversation" status, and an error shows its words and Retry, both in the rows' place; agents get `retry`. Its state's `error` is set only while `status` is `"error"`, so agents don't read a conversation that recovered as failed. The empty part shows only while `"ready"` and adds `empty-title` and `empty-description` parts. `marks` (message indexes) draws search marks beside the scrollbar in the new `marks` part, and the controller adds `scrollToIndex`, `rowElement` and `observe`.
  - Connection Status keeps its width while its countdown runs: the default words pad a lost digit with a figure space, and a host's own words get no padding.
  - When a focused part leaves, focus recovery now finds the next tab stop through open shadow roots and slots, and from inside an inert ancestor.
  - Message's relative day rolls over at midnight, on the same one-minute clock Day Separator reads.
  - Sidebar's resize handle and drawer backdrop carry `data-agent-hidden`, so an open Sidebar is one agent snapshot entry, without its Resizable or Drawer.
  - The AI SDK adapter's `fromUIMessages(messages, { status, error })` gives the chat's error to the last message, typed as the new `UIChatState`. Passing the status alone still works.
  - Picker's base, `pickerBase`, takes `popup: "dialog"`, `select`, `search`, `emptyItems` and `actions` config for Thread Search, and bundles UI SDK's dialog preset, so Picker and Model Selector grow by about 1.4 KB gzip. React `pickerParts` takes `{ icon, trailing }` and web `pickerElements` a config as their third argument. The Composer, and the Wave 5 controls inside it, are unchanged.
  - New Web Components events, renamed where a native or inner UI SDK event takes the plain name:
    - Thread List: `threadselect`, `threadnew`, `threadrename`, `pinchange`, `threadshare`, `threaddelete`, `loadmore` and `openchange`, offered by `can-select`, `can-new`, `can-rename`, `can-pin`, `can-share`, `can-delete` and `can-load-more`.
    - Thread Search: `threadselect`, `threadnew` (with the search text), `threadquerychange` and `openchange`, offered by `can-select` and `can-new`.
    - Sidebar: `openchange`.
    - Connection Status: `connectionretry`, offered by `can-retry`.
    - Share Dialog: `sharevisibilitychange`, `createlink` (`can-create-link`), `revoke` (`can-revoke`), `linkcopy` and `openchange`.
    - Conversation Search: `querychange`, `openchange` and `markschange` (`detail.value`, for the Conversation's `marks` property).
    - Message: `retry` (`can-retry`) and `continue` (`can-continue`).
    - Conversation: `retry` (`can-retry`).
  - **Breaking (types):** Conversation's `api.enterRow(el, index)` is now `api.bindRow(el, index)`, which returns its cleanup; only a render file of your own that binds rows calls it. `PickerOpenChangeReason` adds UI SDK Dialog's reasons, so an exhaustive `switch` over it needs their cases.
- c718d82: Chat core on the shared design system.
  
  - Editing a user message keeps the bubble's place, shape and type, and shows **Cancel** and **Save** in place of the toolbar. Tab moves from the text to them without saving, and focus returns to Edit afterwards. React `MessageEditor` renders the new `MessageEditActions` (`MessageEditCancel`, `MessageEditSave`) after the text area unless you pass children; on Web Components an editor gets a `kind-message-edit-actions` after it unless you write one.
  - A message that isn't the last shows its toolbar on hover or while focus is inside it; the last message, every message on a touch screen, and any branch switcher always show.
  - The user bubble is the `--kind-color-bubble` fill with `--kind-bubble-radius` and `--kind-bubble-padding` at the body size (16/24); the branch arrows are shared icon buttons.
  - Message's Retry and Continue, Conversation's Retry and jump control, and the Composer's Discard are shared buttons (`data-kind-button`). Conversation's error shows a status mark in a new `error-icon` part (`ConversationErrorIcon`), then its words and Retry on one line, as a failed message does. Its empty title is `--kind-text-2xl`.
  - Conversation's loading skeleton draws a user's bubble, an answer's lines of text (no bubble), then another bubble, and no longer pulses.
  - Suggestion takes `layout="wrap"`, which wraps its chips onto more lines without a Carousel, for an empty conversation's starter prompts. Every chip is the shared soft pill (`data-kind-button="soft"`, a size up when wrapped), with a description after its label on the same line. React adds `SuggestionChip` (`SuggestionChipProps`), which `SuggestionItem` now wraps in its Carousel slide.
  - The Composer is a raised slab with `--kind-composer-radius` and `--kind-shadow-composer` and no border; focus changes nothing on it, and dragging files turns its hairline to the accent. Its editor is the body size, Attach, Send and Stop are 36px circles, and Send is the ink primary, faded while there's nothing to send. While Dictation listens in a Composer whose controls wrap, its Cancel, status and Stop sit on the actions row's last line beside Send.
  - Markdown sets body text at the body size (16/24 by default, through `--kind-markdown-font-size`, `--kind-markdown-line-height` and the new `--kind-markdown-tracking`), h3 at 1.125em, h4 to h6 in the muted color, inline code on a tint of the text rather than the hover fill, and a blockquote's text in the text color.
  - Streaming Text's caret is a 2px bar at 60% of the text color, and holds still.
- 82b00d8: Composer controls and menus on the shared system: one ghost trigger, one popup surface and a menu label column.
  
  - Add Menu, Settings Menu, Approval Mode, Model Control, Picker, Model Selector and Context Meter triggers are the shared `data-kind-trigger`: ghost, 32px, filled while open. Their popups are `data-kind-popup`. Menu group labels and plain rows like "More models" start at the item text's column.
  - Model Control lists the models and effort levels in its menu itself, with no Model or Effort submenus: choosing either takes one press after opening, and the menu stays open. The host's choices follow, then its toggles. A model without effort levels keeps the Effort section, every level dimmed. Its `getItems()` data has a group, not a submenu, for each.
  - Approval Mode marks a risky mode once: "Risky" in the danger color, with the label in the text color and no warning mark in the row (the trigger keeps its mark). Learn more moves after the modes, behind a separator, so opening the menu with a key lands on the first mode.
  - Picker and Model Selector triggers size to their label: `--kind-picker-trigger-width` and `--kind-model-selector-width` now set the widest width (14rem by default), not a fixed one. In a composer under 28rem, a Model Selector whose model has an icon shows only the icon. A disabled row keeps its reason readable, and the default placeholders are "Search…" and "Search models…".
  - Reasoning Effort shows its chosen level before UI SDK measures it, and its levels read at 14px.
  - Context Bar chips and "+N" are filled, without a border; an overflow row's remove button shows on hover and focus, and always on touch screens.
  - Context Meter's ring has a visible track, so a part-full meter reads as a gauge, and its description shows only the counts ("57,600 of 128,000 tokens"): its render function gets `countText` instead of `valueText`.
  - Feedback's comment box asks "What went well…" after a thumbs up and "What could be better…" after a thumbs down. The box's title is visually hidden, still naming it, and the text box is named "Comment". `FeedbackCommentText`'s render function receives `placeholder` and `aria-label`.
  - Dictation's Stop is filled with the text color everywhere, its Start, Stop and Cancel are ghost icon buttons, and under reduced motion only the newest 16 bars hold still over the dotted baseline.
- 947a53a: Developer output on the shared design system: Terminal, Stack Trace, Test Results, File Tree, Document, Generated Image, Transcript, Selection, Sources, Inline Citation, Code Block and Markdown Table draw with the shared code surface, buttons, icon buttons, badges and popup.
  
  - **Breaking (Test Results):** the filter is the header's counts, each a toggle button (React `TestResultsCount`, web `kind-test-results-count`) that shows only its tests and, pressed again, every test; the Segmented Control is gone. `TestResultsFilterState` is replaced by `TestResultsCountState`, `onFilterChange` reports `"item-press"` rather than `"input-change"`, and `TestResultsApi` swaps `readFilter`, `syncFilter` and `filterState` for `pressCount`.
  - **Breaking (Sources):** `SourceEntry.initial` and the icon part's `initial` state are gone. Without a favicon the icon shows a link glyph rather than the site's initial.
  - Inline Citation's card adds an `icon` part (React `InlineCitationIcon`, web `kind-inline-citation-icon`) and lists the title before the host, as Sources does.
  - Terminal no longer shows a cursor once the command finishes, reads "exit N" beside the duration rather than an "Exit N" pill, and shows the `$ command` line only when a `label` replaces the command as the title. Lines are measured at their own index, so a narrow screen no longer leaves a gap.
  - Test Results shows one mark per row: a failed test's Stack Trace drops its own mark. Test names wrap to two lines.
  - Document's header keeps its title on a narrow screen, showing Download as an icon; the icon tile is gone, Show more is a text button, and a table inside has row rules only. A Download button's label sits in a `data-document-download-label` span.
  - Markdown Table's Copy floats over the header's end on hover or focus, so the last header lines up with its column. Code Block and Markdown Table fade the edge where lines are cut.
  - Transcript marks the playing segment with its bar and words, not a tint, its search field has no box, and its text sits on a 20px line. Stack Trace's library frames toggle reads as words, not italic code, and locations end in an ellipsis rather than breaking.
- 7afa5ab: Indicators, notices and files say each fact once.
  
  - Loader, Thinking Indicator and Typing Indicator draw the same dots, sized by the new `--kind-dot-size` token (5px; they were 6, 4 and 7px), always before the label. Thinking Indicator's dots now come before its label in the markup too.
  - Breaking: Typing Indicator has no bubble: it no longer draws the user message's fill and radius around an assistant reply, so the dots sit where the reply's first line starts. Set your own background on `[data-slot="kind-typing-indicator"]` to keep one.
  - Breaking: the default labels, and so the accessible names, are "Loading…" and "Thinking…" (were "Loading" and "Thinking").
  - Status is its mark and its words, without the tinted pill and border.
  - A status mark waiting on the person (`awaiting-input`) pulses three times, then holds still, rather than looping until answered.
  - Notice: info and success notices are a plain bordered surface whose mark carries the color; warning and error take the `--kind-tint-fill` tint in place of a tinted border. Dismiss is the shared 28px icon button, with a 44px hit area under a coarse pointer.
  - Attachments and Uploader: an error shows a red mark beside plain words, without a red border, tile or text. File glyphs sit bare, without a tile, and the dropzone's upload glyph without its circle.
  - File sizes under 1 kB read "812 bytes", not "812 byte".
  - Attachments and Uploader show a glyph for a file's kind (image, document, code, spreadsheet, archive, audio or video), from `mediaType` or the extension, through `data-file-kind`; `UploadItem` takes an optional `mediaType`. An attachment chip reads its extension beside its size ("PDF · 482 kB").
  - Notices, attachment chips and upload rows sit on the raised surface with a hairline instead of a 1px border. A finished upload's bar fades out in place.
  - Uploader keeps its action column on every row, so every bar ends at the same place; a finished row drops its bar and reads "3.1 MB · Uploaded"; a failed or cancelled bar stops in gray. Cancel and Retry are the shared icon button.
- b054972: Design system foundation: shared tokens and controls every component can draw on.
  
  - New tokens: a type scale (`--kind-text-xs`, `-sm`, `-md`, `-lg`, `-xl`), which every stylesheet now sizes its text from; state colors (`--kind-color-selected`, `--kind-color-current`, `--kind-color-bubble`, `--kind-color-scrim`, `--kind-color-accent-hover`); one focus ring (`--kind-focus-ring`, `--kind-focus-ring-width`, `--kind-focus-offset`, `--kind-focus-offset-inset`); a radius scale (`--kind-radius-sm`, `-md`, `-lg`); and `--kind-control-height`, `--kind-trigger-height`, `--kind-badge-height`, `--kind-hit-area`, `--kind-popup-radius`, `--kind-shadow-popover`, `--kind-dialog-radius`, `--kind-dialog-top`, `--kind-shadow-dialog`, `--kind-tint-fill`, `--kind-tint-border` and the code surface tokens (`--kind-code-surface`, `--kind-code-radius`, `--kind-code-font-size`, `--kind-code-line-height`).
  - `styles.css` adds shared control styles keyed on `data-kind-button` (ghost, `secondary`, `primary`, `danger`), `data-kind-icon-button`, `data-kind-trigger`, `data-kind-badge`, `data-kind-popup`, `data-kind-dialog`, `data-kind-dialog-title`, `data-kind-scrim` and `data-kind-code`, with a 44px hit area under a coarse pointer.
  - Every focus ring is 2px of `--kind-color-focus`, at least 3:1 on every fill. Step, item, Queue and Stack Trace rows drew a 1.5px ring at half strength (1.9:1), and the internal Switch and Segmented Control drew none.
  - The light `--kind-color-warning` is darker (3.8:1 on the surface, was 2.6:1), and a pending status mark's dashed ring reaches 3:1.
  - `--kind-color-accent` is a touch darker in light and lighter in dark, so accent text reads at 4.5:1 on a selected or current row too.
  - Menu and list rows highlight with `--kind-color-selected` rather than the hover fill; internal menus, pickers' lists and tooltips share one popup radius and shadow, dialogs one radius, shadow, title size and scrim, and a sheet's backdrop shows in dark.
  - The internal Button, Menu trigger, Toggle, Toolbar buttons and Carousel arrows are ghost controls of the shared heights; a pressed internal Toggle fills with `--kind-color-selected` instead of inverting.
  - Running Step-based titles and the Thinking Indicator's label no longer shimmer: the status mark and the dots are the only loops, and `kind-shimmer` is gone.
  - Generated Image no longer draws a moving field, grain or noise dissolve while it works: a flat placeholder, then the preview sharpening with progress, and the image fades in over 200 ms. Its corner label is a solid chip, without `backdrop-filter`.
  - A pointer open of a `menuBase` menu (Add Menu, Settings Menu, Approval Mode, Model Control, Message's regenerate menu) on Web Components no longer highlights the first item, as in React; a keyboard open still does.
  - Pill controls, soft elevation and quiet motion: shared buttons, icon buttons, triggers, chips and badges are pills (`--kind-radius-full`) on a 28/32/36 ladder (`--kind-control-height-sm`, `--kind-control-height`, now 32px, `--kind-control-height-lg`; `data-kind-size`); corners nest concentrically (rows 10, popups 16 with 6px padding, cards 14, the user bubble 22, dialogs 24, the composer 28); popups, dialogs and tooltips sit on `--kind-color-raised` with a hairline in their shadow and no border, and scale in from 0.96 on `--kind-ease-enter`; the scrim blurs. New: `--kind-color-canvas`, `-raised`, `-hairline`, `-pressed`, `-primary`, `-primary-hover`, `-primary-fg`, `-focus`, `--kind-font-sans`, `--kind-font-weight-*`, `--kind-text-body`, `--kind-text-2xl` and each size's `-leading` and `-tracking`, `--kind-radius-full`, `--kind-composer-radius`, `--kind-bubble-radius`, `--kind-bubble-padding`, `--kind-popup-padding`, `--kind-shadow-control`, `--kind-shadow-composer`, `--kind-scrim-blur`, `--kind-material-*`, `--kind-icon-size*`, `--kind-row-height`, `--kind-list-row-height`, `--kind-chat-max-width`, and the motion tokens `--kind-ease-enter`, `-exit`, `-in-out`, `-spring`, `--kind-duration-instant`, `-exit`, `-spring`, `--kind-press-scale`, `--kind-enter-scale` and `--kind-dialog-enter-scale`. Shared buttons gain `soft` and `danger-ghost`, and `primary` is an ink pill that inverts in dark.
  - Hover, pressed, selected and current fills and the border are translucent ink, so they read on any surface; `current` has no blue tint. Dark surfaces are neutral gray.
  - Focus rings show only for the keyboard (`:focus-visible`), in neutral ink, inside rows, chips and scrollers; text fields, the composer included, show none and no longer change their border or glow on focus.
  - A pending shared button keeps its exact width: its label stays in the layout, drawn clear, and its running mark sits centered over it.
  - Shared controls fade to `--kind-disabled-opacity` (0.64) when disabled, as the internal wrappers now do; icons sit 2px closer to a pill's edge and read muted on ghost controls until hover; a filled pill carries a soft top highlight at rest and a slight inner shade while pressed.
  - Under reduced motion, every shared popup and dialog only fades as it enters and leaves; the entering and leaving scales no longer outrank the reset.

## 0.5.0

### Minor Changes

- 72c25a5: Wave 5: Picker, Add Menu, Settings Menu, Approval Mode, Model Control, Context Bar and Dictation, in React and Web Components, with their `@kind-ui` registry items. Model Selector moves onto Picker, Message gains a regenerate-with menu, and the Composer restores drafts and fits narrow screens.
  
  - Every Wave 5 popup takes `presentation`: `"auto"` (the default) is a bottom sheet on small touch screens and a popover elsewhere.
  - `./core` exports the new primitives and their bases, helpers and constants, including `pickerBase`, `pickerPages`, `menuBase`, `menuItems`, `settingsBase`, `addMenuSections`, `approvalModeName`, `approvalModeRows`, `modelEffort`, `fitChips`, `hearComposed` and `createSpeechDictation`, and the package root adds the `PickerItem`, `PickerAction`, `MenuEntry`, `SettingsEntry`, `SettingsToggle`, `SettingsChoice`, `SettingsOption`, `SettingsValues`, `ApprovalModeOption`, `EffortLevel`, `ContextChip` and `RegenerateOption` types. `ModelOption` gains `efforts`, the effort levels a model supports.
  - Model Control is a button reading "GPT-5 · High" that opens a settings menu: Model and Effort are radio submenus, beside the host's own toggles and choices. Its trigger is named "Model, <model>, <level> effort". When a model doesn't support the chosen effort, it uses `modelEffort(levels, model, effort)`, the highest supported level at or below it, else the lowest, and reports the change with reason `"model-change"`.
  - Dictation runs a `DictationSource` the host passes as `source`; `createSpeechDictation` makes one from the browser's speech recognition. Without a `source` it shows no mic button. Its waveform keeps `bars` levels, one bar each with the newest at the end (1 to 256, default 128), cuts the bars that don't fit at the start, and holds its last levels while transcribing.
  - Message takes `regenerateOptions`: Regenerate then opens a menu whose first row is "Try again". `onRegenerate(text, details)` gains `details.optionId`, the option chosen (`undefined` for a plain regenerate or "Try again"), and the Web Components `regenerate` event carries it as `detail.optionId`. Its reasons add `"item-press"`, for a row of the menu, and an agent can choose an option by its label. Hosts written for 0.4 keep working.
  - Composer takes `draftKey` and `draftStorage` (UI SDK's `createLocalStorage` or `createSessionStorage`) to save an uncontrolled draft per conversation and restore it on the next mount, with "Draft restored" and Discard. Its change reasons add `"restore"` and `"discard-press"`, and an agent can `discardDraft`. A controlled `value` never reads or writes storage.
  - Composer has a `context` row above the editor, where a Context Bar placed as its direct child sits, and a direct-child Dictation is a mic icon just before Send. While it listens and transcribes, its waveform takes the editor's place, Cancel the controls', its status the middle of the actions row and Stop sits beside Send, and the box keeps its size. When it stops, its text goes to the end of the draft unless `onText` cancels `details`, through the new api method `appendText(text, source?)` (also on `<kind-composer>`'s `api`), with the new change reason `"dictation"` and the source of the press that stopped it. Below a width of 28rem (a container query on the composer, named `kind-composer`), Model Control and Approval Mode show only their icons (a model without one keeps its name). The composer is now an inline-size container, so one inside a shrink-to-fit parent, like a centered flex column or a flex row, needs a width.
  - Controls placed inside a Composer, like Model Control, Approval Mode or Dictation, take the composer's `data-agent-confirm`: while the composer's `agentConfirm` is on (the default), an agent's action on any of them needs a person too.
  - Question names each radio group by its prompt.
  - Dictation's `error` is `undefined` when there's no error, so an agent doesn't read an idle Dictation as a failed action.
  - Every primitive renders on a server: none reads `document` or cancels an animation frame it didn't schedule.
  - `--kind-color-danger`'s light value darkens from `oklch(0.58 0.21 27)` to `oklch(0.55 0.21 27)`, so danger text meets AA contrast on `--kind-color-hover`.
  - **Breaking:** Model Selector is built on Picker. Its search field beside a button becomes a button whose list holds the search, so its markup and parts change; the Model Selector page's "Changes in 0.5" lists every part. Update copied files along with the package with `npx shadcn@latest add @kind-ui/model-selector --overwrite` (or `@kind-ui/model-selector-web`). Then:
    - Styles hook onto Picker's `data-picker-*` attributes and `--kind-picker-*` variables. `data-model-selector-field` is gone; `--kind-model-selector-width` still sets the button's width.
    - A person's choice reaches `onValueChange` with the reason `"item-press"`, not `"input-change"`.
    - `openLabel` is gone, and the empty text is the new `emptyText` option.
    - On Web Components, set `el.value` instead of calling `el.api.setValue`.
    - A model's `id` must not start with `group:`, which `pages: "groups"` uses for its provider rows.
    - The `internal-combobox` registry item is gone.
  - **Breaking (types):** from `./core`, `filterModels`, `ModelGroup`, `ModelSelectorComboboxState`, `ModelSelectorContentState` and `ModelSelectorItem` are gone, and so are Model Selector's api methods `getModels`, `read`, `search`, `follow`, `syncValue`, `comboboxState` and `contentState`. Its `api.setValue` is offered only while it's enabled, so it's typed `undefined` otherwise: call `api.setValue?.(id)`. Its state's `models` is now `items`, as Picker's is.
  - **Breaking (types):** Message's `api.regenerate` takes an option id first: `api.regenerate(optionId?, event?)`, where 0.4 had `api.regenerate(event?)`. Code that passed an event passes `undefined` before it. Agents' existing calls and the render files are unaffected.

## 0.4.0

### Minor Changes

- 2ec5574: Wave 4: Sources, Inline Citation, Document, Generated Image, File Tree, Terminal, Stack Trace, Test Results, Transcript, Selection and Action, in React and Web Components, with their `@kind-ui` registry items.
  
  - New dependencies: `ansi-sequence-parser` (Terminal's colors) and `stacktrace-parser` (Stack Trace's frames).
  - `./core` exports the new primitives and their helpers (`createAnsiLines`, `parseStack`, `isLibraryFrame`, `pathItems`, `treeValues`, `documentSize`, `testCounts`, `testItems`, `testValue`, `emptyTestsText`, `currentAt` and `searchSegments`), and the package root adds the `FileTreeEntry`, `StackFrame`, `TranscriptSegment`, `TranscriptWord` and `SelectionActionItem` types. `Source` gains an optional `favicon`.
  - Model Selector takes an `icon` per model, shown before its name in the list and in the field: an image URL, or on React an element and on Web Components an element it clones. `ModelOption` takes the icon's type as a parameter (`ModelOption<Icon = string>`), and the list now opens against the whole field.
  - **Breaking:** Model Selector's `contentState` takes the content's instance id, and the render files use a new Combobox item icon. Update copied files along with the package with `npx shadcn@latest add @kind-ui/model-selector --overwrite` (or `@kind-ui/model-selector-web`): until then the React file doesn't compile and the web element throws when it renders.
  - **Breaking (types):** `ModelSelectorOptions`, `ModelSelectorState`, `getModels()` and `ModelSelectorItem` in `./core` use `ModelOption<unknown>`, since core passes icons through untouched, so code that typed them as `ModelOption[]` takes `ModelOption<unknown>[]`. `ModelSelectorContentState` gains `anchor`.
  - Status marks keep their glyph centered at any size and device pixel ratio. Resize a mark with the new `--kind-status-mark-size` (default `16px`, even pixels), set on the mark or any ancestor, rather than `width` and `height`.
  - New `--kind-ansi-*` tokens for the 16 named terminal colors.
  - Queue asks `onRemove` once per item: a host that keeps an item after a failed removal passes a new object for it to allow another try.
  - A Task, Plan or Queue item that's removed and added again plays its entrance again.
  - Step-based components and Guardrail Notice return focus to their own trigger when their content closes with focus inside.
  - Icon buttons and file icons show in forced colors, in Message, Tool, Queue, Checkpoint, Code Block, Markdown Table, Conversation, Composer, Attachments, Uploader and Context Meter.

## 0.3.1

### Patch Changes

- 34c8f20: The docs link between pages and import their examples with relative paths, so kindui.dev can render them from the release tag, and the release's namespace check treats a kindui.dev registry that isn't served yet as empty.

## 0.3.0

### Minor Changes

- 803ea14: Wave 3: Confirmation, Question, Checkpoint, Model Selector, Reasoning Effort, Suggestion, Context Meter, Feedback, Notice and Guardrail Notice, in React and Web Components, with their `@kind-ui` registry items.
  
  - Tool asks for approval through Confirmation: pass `onApprove` and `onDeny` (on Web Components, the `can-approve` and `can-deny` attributes and the `approve` and `deny` events) to offer **Approve** and **Deny**, and `approvalReason` for a reason box. Once the host records the decision, the tool keeps the outcome, like "Approved", not the buttons. Its approval part now sits after the content, so it shows while the tool is closed.
  
    **Breaking:** `ToolState.approval` is now the whole `Approval`, not its state, and `ToolState.approvalLabel` is gone (use `approvalLabel(state.approval)`). `ToolApproval` renders a Confirmation, and a render function passed to it gets the Confirmation's props, whose `label` reads "Run <name>?".
  - Confirmation, Question, Checkpoint and Feedback lock on `createPendingAction` (exported since 0.2.1, and shared with Plan's Accept and Subagent's Stop): a press disables the choices at once, a rejection makes them available again with an error, and a late result for a replaced request changes nothing.
  - Wave 3 callbacks get a `details` whose `source` says who acted, like `"mouse"`, `"keyboard"` or `"agent"`, after the value when they have one: `onApprove(decision, details)`, `onRestore(details)`. Notice's `onDismiss` takes no arguments.
  - New `--kind-color-on-warning` token for marks on the warning fill, and `info` and `warning` status marks.
  - Step, Task, Plan and Chain of Thought rows no longer play their transitions when the page loads on Web Components.
  - The size check also budgets single exports of `./core`, so a component that stops tree-shaking fails it.

## 0.2.1

### Patch Changes

- 74b5748: - Every React render file starts with `"use client"`, so Next.js App Router server components can import them.
  - The composer's attachments area expands and collapses instead of jumping open and shut.
  - Removing the last attachment returns focus to the editor. Attachments takes a `focusFallback` option for where focus goes when no chip is left.
  - Motion helper springs start at rest, so a reversed `expand` no longer overshoots.

## 0.2.0

### Minor Changes

- c1e394a: Wave 2: Status, Reasoning, Tool, Chain of Thought, Task, Plan, Subagent and Queue, in React and Web Components, with their `@kind-ui` registry items.
  
  - Reasoning, Tool, Chain of Thought, Task, Plan and Subagent share the Step base, so they open, close, announce and animate the way Step does.
  - Queue reorders items with the pointer or the keyboard. The host owns the order: `onReorder(id, details)` gets the new position as `details.index` (on Web Components, the `reorder` event's `detail.value` and `detail.index`).
  - Subagent's avatar shows `avatarInitials(name)` when it has no image.
  - Attachments and Uploader animate removed items out, and focus moves to a neighbor while they leave.
  
  **Breaking:** Step's `title` option is now `label` (the `label` attribute on Web Components), because `title` shows the browser's tooltip on a custom element. It still names the step in announcements.

## 0.1.0

### Minor Changes

- 22e23d2: Wave 1: Step and Step List, Conversation, Message, Markdown with Code Block and Markdown Table, Composer with Attachments, Uploader, Loader, Thinking Indicator, Typing Indicator and Streaming Text, in React and Web Components, plus the AI SDK adapter, theme tokens and the `@kind-ui` registry items.
