# `@kind-ui/agent-ui` design spec

- **Status:** Approved design, not implemented. Nothing in this document is a shipped API.
- **Date:** 2026-11-14
- **Repository:** [kind-ui/agent-ui](https://github.com/kind-ui/agent-ui). This repository contains only `@kind-ui/agent-ui`, its docs site, its registry, and its checks. Charts live in [kind-ui/charts](https://github.com/kind-ui/charts) and are out of scope.
- **Audience:** Kind UI maintainers and agents implementing the package, wave by wave.
- **Purpose:** Define one framework-agnostic, agent-operable AI component kit built from scratch on [UI SDK](https://ui-sdk.dev/docs), the standalone repository that builds and releases it, and the separate cleanup that retires `@kind-ui/ai` and `@kind-ui/primitives` from kind-ui/charts.
- **Background:** An earlier "AI foundations" document in kind-ui/charts (`docs/ai-foundations.md`) proposed a Base UI default, `motion/react`, and a `packages/ai` boundary inside the charts repository. This spec replaces those three choices. The foundations document's state-ownership, composer, tool-call, approval, and AI SDK mapping contracts still apply; §4.1 restates them in full so this repository does not depend on that file.

## 1. Goals and non-goals

### Goals

1. Become the go-to styled AI component kit built on UI SDK, so other developers adopt it.
2. Put Kind UI's AI components on one agent-first foundation, UI SDK, instead of Base UI.
3. Ship 56 AI components in six waves, with every agent step built on a shared Step base.
4. Keep behavior framework-agnostic. Launch with React and Web Components, then add Vue, Svelte and Solid layers over the same primitives (0.7).
5. Make every interactive component agent-operable through named actions that work with UI SDK `createAgent` and WebMCP.
6. Meet Kind UI's product criteria: accessibility, reduced motion, explicit async states, typed contracts, and consumer-owned state.

### Non-goals

- Porting code from kind-ui/charts `packages/ai` or `packages/primitives`. `packages/ai/src` in that repository is used only as a catalog of which components exist.
- Exporting general-purpose components (button, popover, menu, and so on). They exist only to serve AI components and stay internal. Picker (Wave 5) is the one public base of this kind, as `stepPrimitive` is: every composer picker spreads it. Sidebar (Wave 6) is public too: it is the frame of a chat app (a thread list or an assistant beside the host's page), composed from UI SDK Resizable and Drawer, not a general control.
- Changing `@kind-ui/charts`, or depending on kind-ui/charts code, scripts, or configuration. This repository mirrors its tooling conventions by copying the conventions, not by importing anything.
- Vue, Svelte, and Solid render layers at launch. They are scheduled for 0.7, after Wave 6 (§7 "Framework layers").
- A TanStack AI adapter at launch. It is scheduled after Wave 4.
- An LLM backend, agent runtime, agent bridge, model provider, transport, store, or universal chat schema.
- Raw HTML rendering in Markdown.

## 2. Architecture

### Layers

```mermaid
flowchart TD
  T["types: neutral data (Message, Step, ToolCall …)"]
  A["adapters/ai-sdk: AI SDK UIMessage → neutral types"]
  C["core: definePrimitive behaviors, markdown engine, motion helper (no framework)"]
  R["react render layer: createParts from @ui-sdk/react/primitive + Tailwind classes"]
  W["web render layer: createParts from @ui-sdk/web + Tailwind classes"]
  F["vue, svelte and solid render layers: createParts from @ui-sdk/vue, @ui-sdk/svelte, @ui-sdk/solid + Tailwind classes (0.7)"]
  A --> T
  C --> T
  R --> C
  W --> C
  F --> C
```

| Layer | Depends on | Must not import |
| --- | --- | --- |
| `types` | nothing | any runtime module |
| `core` | `types`, `@ui-sdk/core`, `motion`, the markdown libraries (§6) | React, other UI frameworks, `ai`, Tailwind |
| `genui` (core subpath: `src/core/genui/`) | `core`, and from `@a2ui/web_core` (optional peer) only `DataModel` from `./state` and `ExpressionParser` from `./expressions`, which bring in neither zod nor Lit (`./state`'s surface models do) | `lit`, zod, `@a2ui/web_core`'s other entries, `@a2ui/agent`, React, other UI frameworks, `ai`, Tailwind |
| `acp` (core files: `src/core/acp.ts`, `src/core/acp-chat.ts`) | `types`, and `@agentclientprotocol/sdk` (exact, optional peer), which brings its own zod | `core`'s other modules, React, other UI frameworks, `ai`, Tailwind |
| `adapters/ai-sdk` | `types`, `ai` types | `core`, React, `@ui-sdk/*` |
| `adapters/ai-sdk/experimental/genui/server` | `types`, `ai` and `@a2ui/agent` (both optional peers; Node only) | `core`, React, `@ui-sdk/*` |
| `react` | `@kind-ui/agent-ui/core`, `@ui-sdk/react` | `ai`, `web` |
| `web` | `@kind-ui/agent-ui/core`, `@ui-sdk/web` | React, `ai` |
| `vue` (0.7) | `@kind-ui/agent-ui/core`, `@ui-sdk/vue`, `vue` | React, `ai`, other layers |
| `svelte` (0.7) | `@kind-ui/agent-ui/core`, `@ui-sdk/svelte`, `svelte` | React, `ai`, other layers |
| `solid` (0.7) | `@kind-ui/agent-ui/core`, `@ui-sdk/solid`, `solid-js`, `@solidjs/web` | React, `ai`, other layers |

Rules:

- Each AI component is one `definePrimitive` definition in `packages/agent-ui/src/core/<component>/`. It owns state, slots, ARIA attributes, keyboard handling, `agent` actions, and `controlled` snapshot keys.
- Render layers are thin: a `createParts(primitive, tagMap)` call, Tailwind classes, and framework-specific children rendering. They contain no behavior logic. A behavior bug is fixed once, in `core`.
- Render-layer files import `core` through the public specifier `@kind-ui/agent-ui/core`, never a relative path, so the registry can copy them byte-for-byte.
- Generative UI stays opt-in. Only the `experimental/genui` subpaths imports `@a2ui/web_core`, and only its two leaves; only `adapters/ai-sdk/experimental/genui/server` imports `@a2ui/agent`, and only it and the `experimental/acp` entries bundle zod; nothing else imports either subpath's modules; and nothing imports `lit`. `scripts/check-ui-sdk-usage.mjs` fails otherwise, and `check:size` fails a client entry whose bundle holds zod or Lit, or any entry but `experimental/acp`'s that bundles the ACP SDK.
- Styling uses Tailwind v4 utilities keyed on UI SDK `data-*` state attributes (for example `data-[status=running]:`, `data-open:`). Data-dependent values (progress width, token ratios) use CSS variables set by the primitive. No runtime CSS-in-JS, apart from the search highlight rules (exception "Conversation search highlights").
- Web Components render into light DOM so Tailwind utilities and consumer styles apply. Custom element tags use the `kind-` prefix (for example `<kind-composer>`).
- Vue, Svelte and Solid layers (0.7) render the same primitives with the same part names, options, state, classes and default children as the React layer, in each framework's idiom: Vue `v-model:<key>`, scoped slots and a `#render` slot; Svelte `bind:<key>`, snippets and a `render` snippet; Solid props, function children and a `render` prop. File shapes: Vue `src/vue/<name>.ts` (render functions), Svelte `src/svelte/<name>/` (`index.ts` and `.svelte` parts, runes only), Solid `src/solid/<name>.tsx` (Solid 2). The floors are UI SDK's: Vue 3.5, Svelte 5.33, Solid 2.

### Building on UI SDK

Components are built on UI SDK, not around it.

- Every public component and every internal general component is a `definePrimitive` definition, or a ready-made UI SDK component. Every React and Web Components render file renders through `createParts` (React and Web Components) or wraps a ready-made UI SDK component.
- Focus management, keyboard navigation, popups, dismissal, selection, scroll following, live announcements, and ARIA roles and states come from UI SDK: slot `role`/`focus`/`press`/`keys` declarations, UI SDK components, and `@ui-sdk/core` behaviors (for example `createRovingFocus`, `createStickToBottom`, `announce`). Hand-written versions of these are not allowed.
- Code written outside UI SDK is limited to the exceptions below. Each exception sits in a primitive's `api`, a slot's `on` handler, or a framework-free module in `core`, never in a render layer:

| Exception | Why UI SDK does not cover it |
| --- | --- |
| Streaming markdown engine (§6) | Content parsing, not interaction. |
| Motion helper presets (§6) | Animation values. Presence still uses UI SDK `animateIn` / `animateOut`. |
| Attachment and Context Bar chip removal on Delete/Backspace | Application action on a focused item. Focus movement stays with `createRovingFocus`, and the keys are declared on the slot. |
| Queue item removal on Delete/Backspace | The same action on a focused Queue row, which keeps the list to one Tab stop. Its pointer remove control is hidden from assistive technology, like Attachments'. Focus movement stays with `createRovingFocus`, and the keys are declared on the slot. |
| Test Results failure rows keep the Tree's keys | UI SDK's Tree handles keys and presses on anything inside a row, so a failed test's Stack Trace couldn't take Enter or a press without toggling the row. The failure part cancels the keys and clicks the Tree handles once the trace has had them, which the Tree then skips, and presses a focused button on Enter. Roving focus, expansion and typeahead stay the Tree's. |
| Composed UI SDK component events on Web Components | `@ui-sdk/web` reports a component's changes and actions only as events on its own element, which don't bubble (File Input's `valuechange` and `reject`, Menu's and Command's `action`, Slider's `valuecommit`, …). `core/composed-events.ts` (`hearComposed`) hears the named events of the `ui-*` elements inside a slot's element as they capture, from that slot's `bind`, and hands them to the callbacks React passes as props. The composer, the uploader and every Wave 5 component that composes a UI SDK component use it. |
| Model Control submenu initial focus | UI SDK Menu can focus the first or last item, but cannot name a selected radio item as the initial focus target. `core/model-control/open-row.ts` focuses the checked item once when the row opens. UI SDK still owns the focus that follows, keyboard navigation and dismissal. |
| Dictation audio and speech | Microphone capture, its levels and speech recognition are platform APIs (`getUserMedia`, Web Audio `AnalyserNode`, `SpeechRecognition`) no UI SDK behavior covers. `core/dictation.ts` listens to them inside a `DictationSource`, started only from a person's or a confirmed agent's press. |
| Conversation search highlights | Conversation Search paints its matches with the CSS Custom Highlight API (`CSS.highlights`, `Highlight` and `Range`s over the text of the rows in view), which changes no DOM and no focus, and which no UI SDK behavior covers. Its `::highlight(kind-search)` and `::highlight(kind-search-current)` rules join the document as one constructed stylesheet in `@layer components` the first time it paints, the one runtime stylesheet, since Lightning CSS 1.32 (Tailwind before 4.3.5) warns on any `::highlight()` in an app's CSS. Finding the matches uses `matchRanges`. Moving to one goes through the Conversation controller: `createVirtualizer`'s `scrollToIndex` when virtualized, else the row's `scrollIntoView`, since an unvirtualized conversation has no UI SDK behavior that scrolls to a row. |
| Conversation position restore | `createVirtualizer`'s `scrollToIndex` brings a saved row to the top but takes no offset within it. `core/conversation/position.ts` sets the viewport's `scrollTop` once, only to bring back a saved `{ key, offset }` within that row, when the conversation's `positionKey` changes, it mounts with a saved position, or the host calls `restore`; it also reads `scrollTop` for `position()`, and the minimap (`core/conversation/minimap.ts`, through `scrollTopOf`) reads it to place its window. For a host-owned viewport with visible range reporting on, it binds a passive scroll listener to read the range. Nothing else in the conversation writes the scroll position. Remove it once UI SDK's `scrollToIndex` takes an offset. |
| Conversation minimap navigation | `core/conversation/minimap-navigation.ts` draws and binds native turn buttons and one preview in the lazy track shared by all layers. The buttons use UI SDK's `createRovingFocus` for keys and tab stops; native click activates them. `core/conversation/turn-preview.ts` builds the one preview card the minimap and the turn rail's ticks share, a `role="tooltip"` described by `aria-describedby`, which `bindLayer` and `position` place and dismiss. The standalone minimap observes its host's scroll events to move the viewport window and jumps through the host's virtualizer. |
| Conversation text selection | `core/conversation/selection.ts` listens to the owning document's `selectionchange` while the viewport is bound. It reads the native range and passes the covered row indexes to UI SDK's virtualizer. Native drag selection and edge scrolling stay with the browser. |
| Sandboxed frames and their message bridge | Preview Frame and Tool Frame load untrusted pages and HTML into an `iframe` and talk to MCP Apps over `postMessage`, which no UI SDK behavior covers. `core/sandbox.ts` sets the `sandbox` flags and the Content Security Policy before each navigation, listens to the frame's `load` and to `message` on its window, takes a message only from the frame's own window and origin, and stops posting once the frame navigates away. |
| ACP request cancellation | `core/acp.ts` and `core/acp-chat.ts` listen to request and turn `AbortSignal`s to settle pending ACP permissions. Neither binds DOM events. The optional protocol SDK and its schema validator are reachable only through the experimental ACP entries. |
| Full screen | Preview Frame, Tool Frame and a Code Block's diagram go full screen in place, which no UI SDK behavior covers: `core/full-screen.ts` asks for the Fullscreen API on the surface, so Escape reaches the browser while focus is inside a frame, listens to the document's `fullscreenchange` to hear it end, and falls back to `bindLayer`'s top layer where the browser refuses. An expand that didn't start inside the surface moves focus to its Full screen toggle and gives it back when it collapses. |
| A2UI surface URL policy | A generated surface loads media, opens links and embeds pages from URLs a model wrote, which no UI SDK behavior checks. `core/genui/` passes each one through `sanitizeUrl` and A2UI's URL policy for its context (`media`, `navigation`, `embed`) before it reaches an element: A2UI's baseline, then the host's policy. A blocked URL never reaches the page. |
| Composer page paste | A paste outside every text field, dialog and menu has no element of the composer's to land on, so with `focusOnPaste` `core/composer/page-focus.ts` listens for `paste` on the document and takes its text into the prompt and its files through a File Input controller's `addFiles`, which checks them as a drop. Focus moves through the Token Input controller. |
| Composer selection before focus | Token Input's public adapter returns no selection before focus. `core/composer/selection.ts` reads the existing browser range only when both endpoints are in the editor, counting each token as one offset. It never moves focus or writes the selection. |
| Conversation new-message counter | Counts messages added while not following. Following itself uses `createStickToBottom`. The standalone controller reads geometry through `scrollTopOf` when connecting or jumping so its snapshot is current before the SDK's scroll observer runs. Its observe-only mode reads the host viewport on scroll and resize without connecting `createStickToBottom`, because that behavior writes the scroll position and competes with the host's virtualizer. |
| Streaming Text append diff and Composer draft settlement | Pure data rules. |
| Clipboard writes for copy actions | `navigator.clipboard.writeText`, and `navigator.clipboard.write` for a table copied as HTML (`text/html` beside `text/plain`), used only if the pinned UI SDK has no clipboard utility. |

  A new exception requires a spec change that adds a row to this table.
- Contributors and agents read the installed UI SDK docs before building a component: `node_modules/@ui-sdk/<framework>/docs/llms.txt`, plus `docs/core.md` and `docs/rendering.md` in the same package. They also use the official `ui-sdk` skill (`npx skills add vercel-labs/ui --skill ui-sdk`; a matching copy ships at `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md`). `AGENTS.md` states this.

### Internal general components

AI components need general controls. These are UI SDK components or `@ui-sdk/core` behaviors styled for Kind UI. They live in `packages/agent-ui/src/internal/` (behavior) and `src/react/internal/` / `src/web/internal/` (render), are not in package exports, and are not documented as public API. Registry items that need them pull them in as hidden registry dependencies (§9.2).

| Internal component | UI SDK source | Used by |
| --- | --- | --- |
| Button | Button | almost all |
| Collapsible | Collapsible, `bindPanel`, `bindFindable` | Step and every Step-based component, Sources, Queue |
| Popover, Tooltip | Popover (`createPopup`; Context Meter and Inline Citation add hover and focus opening; Wave 5 popups take `presentation`), Tooltip | Feedback, Checkpoint, Context Meter, Inline Citation, Picker, Context Bar |
| Menu | Menu (checkbox and radio items, submenus, `presentation`) | Message, Add Menu, Settings Menu, Approval Mode, Model Control, Thread List (row actions) |
| Command | Command | Picker, Model Selector, Thread Search |
| Slider, Switch | Slider; Switch's look for Settings Menu's checkbox items | Settings Menu, Model Control |
| Alert Dialog, Dialog | Alert Dialog, Dialog (`createPopup` with `dialogPreset` for Generated Image) | Checkpoint, Generated Image, Thread List (delete), Thread Search, Share Dialog |
| Resizable, Drawer | Resizable (a collapsible panel with pixel sizes and a saved layout), Drawer (a side sheet) | Sidebar |
| Input | Input, Input Group, Clear | Transcript, Conversation Search, Share Dialog |
| Scroll Area | Scroll Area, `createStickToBottom` | Conversation, Terminal, Code Block, Markdown Table, Document |
| Token Input, Trigger Menu | Token Input, Trigger Menu | Composer |
| File Input | File Input | Composer, Uploader |
| Segmented Control | Segmented Control | Reasoning Effort, Test Results, Share Dialog |
| Toolbar, Toggle | Toolbar, Toggle, and for Selection `position` and `bindLayer` | Message, Code Block, Feedback, Selection, Document |
| Carousel | Carousel | Suggestion, Inline Citation |
| Tree | Tree, `treeFromPaths` | File Tree, Test Results |
| Avatar | Avatar | Message, Subagent |
| Meter, Progress | Meter, Progress | Context Meter, Plan, Uploader, Generated Image |
| Radio, Checkbox, Textarea | Radio, Checkbox, Textarea | Question, Feedback, Confirmation |

### Repository layout

The repository is an npm workspace. It mirrors kind-ui/charts conventions (npm 11.9 with a committed root lockfile, Node 22.22 or newer (24.11 on Node 24), strict TypeScript with NodeNext modules and explicit `.js` imports, Biome, Changesets, Tailwind v4, Vite fixtures, Playwright) without depending on that repository.

```text
agent-ui/                         # repository root (kind-ui/agent-ui)
  package.json                    # private workspace root "agent-ui-workspace"; workspaces: packages/*, apps/*
  package-lock.json
  .nvmrc                          # 22
  .npmrc
  biome.json                      # lint and format for the whole repository
  tsconfig.base.json              # strict, NodeNext, shared by every tsconfig
  AGENTS.md                       # agent routing map: commands, ownership contracts, where things live
  README.md  CONTRIBUTING.md  SECURITY.md  LICENSE
  .changeset/
    config.json                   # baseBranch main, access public
    README.md                     # release handoff (§9.3)
  .github/workflows/
    ci.yml                        # §9.4
    version.yml                   # Changesets version PR (§9.3)
    release.yml                   # exact-artifact publication (§9.3)
  packages/agent-ui/
    package.json                  # @kind-ui/agent-ui
    README.md                     # public API reference
    LICENSE
    tsconfig.json
    src/
      index.ts                    # neutral types only (explicit reexports)
      types/                      # Message, Part, Step, ToolCall, Approval, Source, …
      core/
        index.ts                  # explicit reexports of every public primitive
        step/                     # shared Step base
        conversation/ message/ composer/ …   # one folder per component
        markdown/                 # incremental engine: splitter, repair, sanitizer, AST
        motion/                   # enter/exit/layout helper over motion + UI SDK
      internal/                   # internal general-component primitives (not exported)
      adapters/ai-sdk/            # AI SDK mapping (separate entry)
      react/                      # React render layer = registry source (not in npm exports)
        internal/
      web/                        # Web Components render layer = registry source (not in npm exports)
        internal/
      styles/agent-ui.css         # Tailwind v4 source registration and theme tokens
    tests/
      core/                       # framework-independent unit tests (node --test)
      fixtures/react/             # Vite fixture app for Playwright
      fixtures/web/               # Vite fixture app for Playwright
  apps/docs/                      # docs site: component reference pages and per-wave showcase pages
  registry/
    catalog.mjs                   # agent-ui registry catalog (§9.2)
    README.md                     # registry build, naming, and consumer-check notes
  scripts/
    build-registry.mjs            # builds the shadcn registry from registry/catalog.mjs
    check-package.mjs             # packed-package gate (§10)
    check-registry-consumers.mjs  # installs registry items into clean consumers (§10)
    check-ui-sdk-usage.mjs        # fails when a component bypasses definePrimitive/createParts (§2)
    run-checks.mjs                # ordered check runner used by npm scripts and CI
  tests/
    browser/wave-<n>/*.spec.ts    # Playwright specs, both render layers
    types/                        # consumer type tests (NodeNext, Bundler, no-ai, pinned-ai)
  playwright.config.mjs           # one config; one project per wave × render layer
  artifacts/                      # generated, git-ignored (packed tarball, registry output, evidence)
```

Layout decisions:

- **One runtime package.** `packages/agent-ui` is the only published package. `apps/docs` is a private workspace that consumes the package through the workspace link and imports render-layer source the same way registry consumers do, through `@kind-ui/agent-ui/core`.
- **One docs app.** The docs site holds both component reference pages and one showcase page per wave. There is no separate showcase app.
- **One Playwright config.** Browser specs live in root `tests/browser/`, grouped by wave. `playwright.config.mjs` defines a project per wave and render layer (for example `wave-1-react`, `wave-1-web`), each serving its fixture through a Vite web server on a fixed port with Chromium.
- **Generated output stays out of git.** Package tarballs, registry output, consumer projects, and test evidence go under `artifacts/`.

### Root scripts

Every script below is defined in the root `package.json`. Package-scoped commands also exist in `packages/agent-ui/package.json` so contributors can check the package without building the docs site.

| Script | Runs |
| --- | --- |
| `build` | `tsc -b packages/agent-ui` |
| `lint` / `format` | `biome check . && node scripts/check-ui-sdk-usage.mjs` / `biome check --write .` |
| `typecheck` | `build`, then `tsc` over `tests/types/`, fixtures, `apps/docs`, and tooling scripts |
| `test:unit` | `node --test` over `packages/agent-ui/tests/core/` |
| `test:browser` | `playwright test` (accepts `--project` and `--shard`) |
| `check:package` | `node scripts/check-package.mjs` |
| `build:registry` | `node scripts/build-registry.mjs` |
| `check:registry-consumers` | `node scripts/check-registry-consumers.mjs` |
| `check:fast` | `lint`, `typecheck`, `test:unit` |
| `check:packed` | `check:package`, `build:registry`, `check:registry-consumers` |
| `check` | `check:fast`, `check:packed`, `test:browser` |
| `dev:docs` / `build:docs` | docs site dev server / production build |
| `changeset` | `changeset` |

Every new check script joins `npm run check`.

## 3. Public exports

`packages/agent-ui/package.json` `exports` (explicit; no wildcard):

| Specifier | Contents | Runtime deps |
| --- | --- | --- |
| `@kind-ui/agent-ui` | Neutral types and type guards | none |
| `@kind-ui/agent-ui/core` | Every public primitive definition (`stepPrimitive`, `composerPrimitive`, …), their option and state types, the markdown engine, the motion helper, the ANSI and stack trace helpers, the dictation source (`createSpeechDictation`), the date and time labels (`core/time.ts`) | `@ui-sdk/core`, `motion`, the markdown libraries (§6), `ansi-sequence-parser`, `stacktrace-parser` |
| `@kind-ui/agent-ui/adapters/ai-sdk` | `fromUIMessages`, `fromUIMessagePart`, `toApprovalResponse`, `fromChatStatus` | none (`ai` types only) |
| `@kind-ui/agent-ui/experimental/genui` | Generative UI: A2UI v1.0 surfaces rendered with Agent UI blocks | `@a2ui/web_core` (optional peer: `./state` and `./expressions` only) |
| `@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui` | Generative UI's data parts on an AI SDK chat, and `surfaceAction` and `surfaceState` for a surface's client wiring | none (`ai` types only) |
| `@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui/server` | Generative UI on an AI SDK route: the prompt, and the stream that checks the model's A2UI (Node only) | `@a2ui/agent` and `ai` (optional peers) |
| `@kind-ui/agent-ui/experimental/acp` | The ACP backend over a connection to a coding agent's process, and `ndJsonStream` | `@agentclientprotocol/sdk` (exact, optional peer) |
| `@kind-ui/agent-ui/experimental/acp/chat` | `createAcpChat`: an ACP agent as a chat for `ChatConversation` and `ChatComposer` in every layer | `@agentclientprotocol/sdk` (exact, optional peer) |
| `@kind-ui/agent-ui/styles.css` | Tailwind v4 source registration and theme tokens | none |

Every `experimental/` specifier is outside semver: it may change or be removed in a minor release. Generative UI ships only from them, and no other entry reaches its modules (`scripts/check-package.mjs`).

Dependency policy:

- `@ui-sdk/core` is a dependency pinned to an exact version (no range). The latest at spec time is `0.1.0-beta.1`; Wave 1 pins the exact version it is built and tested against.
- `@ui-sdk/react`, `@ui-sdk/web`, `@ui-sdk/vue`, `@ui-sdk/svelte` and `@ui-sdk/solid` are not dependencies of the npm package. Registry items declare them at the same exact version as `@ui-sdk/core`.
- `motion` is a dependency pinned exactly. Only its framework-agnostic API (`animate`, spring options) is used.
- The markdown libraries are dependencies pinned exactly (reason: §6): `mdast-util-from-markdown`, `mdast-util-gfm`, `micromark-extension-gfm`, `mdast-util-definitions`, `mdast-util-to-string` (a link's plain text; already part of `mdast-util-from-markdown`), `micromark-util-sanitize-uri`, `marked` (block lexer only), and `remend`.
- `ansi-sequence-parser` (Terminal's SGR styles, §7) and `stacktrace-parser` (Stack Trace's `stack` text, §7) are dependencies pinned exactly, each behind one core module (`core/ansi.ts`, `core/stack.ts`).
- `@a2ui/web_core` and `@a2ui/agent` are optional peer dependencies with caret ranges (`^0.19.0` and `^0.4.1`), tested at exact dev versions inside them, and move together, since the server validates with the `web_core` the client's `DataModel` and `ExpressionParser` come from. A caret on a 0.x version takes patch releases only, so a consumer's patch bump installs while a new minor, which may break, needs a release of ours. Only `./experimental/genui` imports `@a2ui/web_core`, through its two zod-free leaves; only `adapters/ai-sdk/experimental/genui/server` imports `@a2ui/agent`. A consumer installs them only to use those entries, and `.`, `./core` and the other entries import and type-check without them. Every bump of the pair must pass the server-validator test over A2UI's basic examples.
- `@agentclientprotocol/sdk` is an optional peer dependency pinned exactly. Only the two `experimental/acp` entries import it; a consumer installs it only to use them.
- `ai` is an optional peer dependency used only for adapter types. A consumer without `ai` must install, typecheck, and run every entry, including the adapter's other exports.
- No React, Vue, Svelte or Solid peer dependency on the npm package.

Styled React, Web Components, Vue, Svelte and Solid layers are distributed only through the registry (§9.2); the package gains no `./react`, `./vue`, `./svelte` or `./solid` entry (framework layers plan D2). Upgrading any `@ui-sdk/*` package is a separate PR with its own changeset and a full `npm run check`.

## 4. Core types and adapters

### 4.1 Ownership and behavioral contracts

These contracts come from the earlier AI foundations work and bind every component in this spec.

**State and action ownership:**

| Concern | Owner | Component responsibility |
| --- | --- | --- |
| Messages, order, IDs, conversation status | Host/SDK | Render supplied state using stable keys |
| Transport, retries, cancellation, persistence | Host/SDK | Invoke only supplied capabilities; display explicit outcomes |
| Tool input, execution, output, and permissions | Host/SDK | Distinguish partial input, readiness, running, and terminal results |
| Approval request and accepted decision | Host/server | Submit an identified decision and display authoritative state |
| Draft text | Local or controlled host | Preserve edits on failure and while earlier submissions settle |
| Disclosure and presentation | Local or controlled host | Keep semantic keyboard and focus behavior and consumer control |
| Pending UI action and inline failure | Component or host, per documented callback | Prevent duplicate activation and ignore obsolete completions |

Components never duplicate the host conversation store. Presentation state derived from host data is computed from current props or options, not mirrored. A component's pending UI action does not authorize execution or prove persistence.

**Composer contract:**

- The composer is a real form with an accessible textarea and explicit action slots.
- Controlled and uncontrolled drafts are mutually exclusive.
- IME composition never submits, and consumer event cancellation is respected.
- Submit snapshots the draft and blocks duplicate in-flight activation. A failed or rejected submission preserves the draft. A successful acknowledgement clears only the submitted snapshot, never newer edits.
- The host callback defines acknowledgement. An SDK promise settling may mean the SDK action finished, not that the message was durably accepted; the draft is not cleared merely because a transport wrapper resolved after reporting an error elsewhere.
- Stop, retry, and submit controls render only when the host supplies the capability. The component creates no transport and never retries silently.
- Unmounting or switching conversations discards pending completions for the old draft. Pending and error UI are announced without moving focus.
- Draft restore (Wave 5) saves only an uncontrolled draft, to host-chosen storage under the host's `draftKey`, and restores it only into an empty editor. A resolved submission removes the saved draft only when it still equals the submitted snapshot. A controlled draft is never read from or written to storage.

**Tool call and result contract:**

- `messageId` and `toolCallId` are preserved across updates. Disclosure may be local; lifecycle is always host-supplied.
- Streaming arguments, ready input, execution, approval, and terminal outcomes stay distinguishable. Partial input is shown as partial, never as a completed request.
- `0`, `false`, `""`, and `null` are valid output. Output presence comes from the explicit field or tag, never from truthiness.
- Error, denial, and host-confirmed cancellation are separate outcomes. A chat-level interruption alone does not prove any pending tool was cancelled.
- Concurrent calls update independently by identity. Updating one tool never resets another tool's disclosure or pending interaction.
- Model output is never rendered as trusted HTML, and generated code is never evaluated.

**Approval contract:**

- The message, tool-call, and approval IDs are preserved. Each interaction binds to a specific request generation; the host validates that it is still actionable before accepting a response. A late response is never transferred to a replacement request, even in the same visual position.
- Requested, locally submitting, submission failed, response recorded, denied, and the resulting execution state are distinct.
- Duplicate activation is disabled synchronously while a response is in flight. On failure, a still-current request stays retryable. Stale success or failure after replacement, unmount, or authoritative resolution is ignored. The pending lock releases when the host reports a result for the current generation or the request is replaced.
- Only host-supplied approve and deny choices render. Automatic decisions are status, not manual controls. An "always allow" preference is host policy, not a built-in permission system. The server remains responsible for authorization, validation, and persistence.

### 4.2 Neutral types (proposed contract)

These types are the only data contract between hosts and components. Components never import SDK types.

```ts
type Role = "user" | "assistant" | "system";
type MessageStatus = "submitted" | "streaming" | "complete" | "error" | "aborted";

interface Message {
  id: string;
  role: Role;
  status: MessageStatus;
  parts: Part[];
  createdAt?: string; // ISO 8601
  author?: { id: string; name: string; avatarUrl?: string }; // who wrote it, when it isn't obvious from role
  error?: { message: string }; // why a message with status "error" failed
  metadata?: Record<string, unknown>;
}

interface Thread {
  id: string;
  title: string;
  updatedAt?: string; // ISO 8601; picks the thread's date group
  pinned?: boolean;
  group?: string; // a host group (a project, a folder) in place of the date group
  href?: string; // the thread's own URL, so a row is a real link
  status?: "running" | "awaiting-input" | "error"; // work still going on in the background
  unread?: boolean;
  snippet?: string; // Thread Search: the text that matched
}

type Part =
  | { type: "text"; id: string; text: string; state: "streaming" | "done" }
  | { type: "reasoning"; id: string; text: string; state: "streaming" | "done" }
  | { type: "file"; id: string; name: string; mediaType: string; url: string }
  | { type: "source"; id: string; source: Source }
  | { type: "step"; id: string; step: Step }
  | { type: "data"; id: string; name: string; data: unknown };

type StepStatus =
  | "pending" | "running" | "awaiting-input" | "complete" | "error" | "cancelled";

interface StepBase {
  id: string;
  status: StepStatus;
  title: string;
  startedAt?: string;
  endedAt?: string;
  error?: { message: string; detail?: unknown };
  children?: Step[];
}

type Step =
  | (StepBase & { kind: "reasoning"; text: string })
  | (StepBase & { kind: "tool"; call: ToolCall })
  | (StepBase & { kind: "task"; items: TaskItem[] })
  | (StepBase & { kind: "plan"; items: PlanItem[] })
  | (StepBase & { kind: "subagent"; agent: { id: string; name: string } })
  | (StepBase & { kind: "terminal"; command: string; output: string; exitCode?: number })
  | (StepBase & { kind: "tests"; suites: TestSuite[] })
  | (StepBase & { kind: "custom"; name: string; data: unknown });

interface ToolCall {
  toolCallId: string;
  name: string;
  dynamic: boolean;
  input: { state: "streaming" | "ready"; value: unknown };
  // Output presence is decided by this field existing, never by value truthiness.
  output?: { state: "available" | "preliminary"; value: unknown };
  outcome?: "error" | "denied" | "cancelled";
  approval?: Approval;
}

interface Approval {
  approvalId: string;
  generation: number; // increments when the host replaces a request
  state: "requested" | "submitting" | "submit-failed" | "responded" | "auto";
  decision?: { approved: boolean; reason?: string };
}
```

`Source`, `TaskItem`, `PlanItem`, and `TestSuite` are plain data records in `packages/agent-ui/src/types/` with exactly the fields their components render (§7). Type-level rules from §4.1:

- Preserve `id`, `toolCallId`, and `approvalId` across updates; components key by them.
- `0`, `false`, `""`, and `null` are valid tool output.
- `error`, `denied`, and `cancelled` are distinct outcomes. A chat-level stop does not mark pending tools `cancelled`; only host-confirmed data does.
- `approval.state === "auto"` renders as status with no manual controls.

### 4.3 AI SDK adapter

`@kind-ui/agent-ui/adapters/ai-sdk` is a pure mapping module. It never calls the SDK.

- `fromUIMessages(messages)` maps AI SDK `UIMessage[]` to `Message[]`; `fromUIMessagePart` maps one part; `fromChatStatus` maps chat status to the last message's `MessageStatus`.
- Tool part states map as below. The source states were observed in `ai@7.0.136` during the earlier foundations audit. Wave 1 rechecks them against the exact pinned `ai` version (latest at spec time: `7.0.173`) and records differences in the adapter section of `packages/agent-ui/README.md`.

| AI SDK state | Neutral result |
| --- | --- |
| `input-streaming` | `input.state = "streaming"`; Step `running` |
| `input-available` | `input.state = "ready"`; Step `running` |
| `approval-requested` | `approval.state = "requested"`; Step `awaiting-input` |
| `approval-responded` | `approval.state = "responded"`, decision preserved; Step `running` |
| `output-available` | `output` set (`preliminary` when the SDK marks it); Step `complete` |
| `output-error` | `outcome = "error"`, input preserved; Step `error` |
| `output-denied` | `outcome = "denied"`; Step `cancelled` |

- The mapper never guesses absent states. Execution progress and cancellation appear only when host data supplies them.
- Static (`tool-<name>`) and dynamic tools both map, with `dynamic` set accordingly. Opaque approval metadata is preserved and never treated as authorization.
- Unknown part types map to `{ type: "data" }` and never throw.
- `toApprovalResponse(approval, decision)` returns the argument the host passes to the SDK's approval-response function.
- Tests use fixtures only: compile-time assignability against the pinned SDK types and runtime mapping of every state. No model provider and no paid requests.

## 5. Step base

All agent steps share one primitive: every step component builds on a common Step base.

**Parts:** `root`, `trigger`, `icon`, `title`, `meta` (duration, counts), `content`, `children`.

**Behaviors:**

- Collapsible content via `bindPanel`, with `bindFindable` so find-in-page reveals collapsed text.
- `StepList` groups sibling step triggers under `createRovingFocus`: one Tab stop, arrow keys between steps, Home and End.
- `createFocusRecovery` keeps focus valid when a step is removed.
- `announce` (polite) fires only on transitions to `awaiting-input`, `complete`, `error`, and `cancelled`. Streaming updates are never announced.

**Options:** `status`, `label`, `open` / `defaultOpen` / `onOpenChange`, `autoOpen: "running" | "never"` (default `"running"`), `motion` (§6).

**Auto open and close:** With `autoOpen: "running"`, a step opens when it enters `running` or `awaiting-input` and closes when it reaches `complete`. It stays open on `error`. Once a person or agent toggles a step, auto behavior stops for that step. Find in page counts as a person: a step it opens stays open when it completes.

**Web Components `title`:** the option that names a step in announcements is `label` in both render layers, not `title`. On `<kind-step>`, `title` is HTML's advisory attribute: it stays on the element, so it is the tooltip over the whole step, and Chromium reads it as the step's accessible description (checked in Wave 2 Task 1).

**Attributes:** `data-status`, `data-open`, `data-kind`, and `--kind-step-duration` (seconds, when known).

**Agent actions:** `expand`, `collapse`. **Snapshot keys:** `open`, `status`.

Built on Step: Reasoning, Chain of Thought, Tool, Task, Plan, Subagent, Action, Terminal, Stack Trace, and Test Results. `stepPrimitive` is public so consumers can build custom steps.

## 6. Cross-cutting approaches

### Motion

- Animation uses `motion`'s framework-agnostic `animate` with spring options, plus UI SDK `animateIn` / `animateOut` for presence.
- An in-house helper in `packages/agent-ui/src/core/motion/` provides three framework-agnostic functions:
  - `enter(el, preset)`: applies the start state and animates in.
  - `exit(el, preset): Promise<void>`: keeps the element mounted until the exit finishes, then resolves. Calling `enter` during an exit reverses from the current value.
  - `layout(el, measureBefore)`: FLIP animation for size or position changes (step expand, queue reorder).
- Every animated primitive accepts `motion: "auto" | "reduced" | "none"` (default `"auto"`, which follows `prefers-reduced-motion`).
- Every animation has a reduced version: no translation, scale, or height animation; at most a 120 ms opacity fade. `"none"` applies the final state instantly.
- Loading indicators (Loader, Thinking Indicator, Typing Indicator) use a smooth staggered fade that flows across their dots, never synchronized blinking. Reduced motion shows the label and dots at steady opacity.
- Streaming updates never remount active inputs or move the reader's scroll position.
- **Removed items:** a component that renders items from host data (Queue, Attachments, Uploader) keeps a removed item as a leaving row until its exit finishes.
  - The row stays in place, `inert` and `aria-hidden`, and plays the `"fade"` preset through `exit`. The rows after it then move into place with `layout`.
  - Leaving rows aren't in the component's items, the agent snapshot or roving focus.
  - Under reduced motion the row fades for 120 ms and nothing slides; under `"none"` it leaves at once.
  - Components whose children the host renders (Conversation rows, nested steps) remove a child at once.

### Streaming Markdown renderer

This is the hardest piece. `core` owns a framework-agnostic engine built from framework-agnostic open-source parts, so Kind UI writes only the glue:

1. **Block splitting.** The `marked` block lexer splits source into top-level blocks, and only the text after the final blocks is lexed again on append. A block is final once it ends with a blank line and is followed by two more blocks: final blocks are immutable, keyed by `index:hash`, and never re-parsed. A document with link reference definitions outside code stays one block. Footnotes split like any other block, a definition together with its indented continuation: a footnote reference renders as its own text whether or not its definition shares the parse (a reference directly followed by `(url)` renders as a link when split). A `<details>` and the blocks up to its `</details>` render as one block, holding those blocks as its own, each final and kept as any other is.
2. **Tail parsing.** On each append, only the open (non-final) blocks are parsed, with `mdast-util-from-markdown`, `micromark-extension-gfm`, and `mdast-util-gfm`. These are framework-agnostic and CommonMark/GFM compliant, so Kind UI does not maintain a parser.
3. **Repair.** While streaming, the last block is repaired with `remend` (self-healing markdown) before parsing: unterminated emphasis, inline code, and strikethrough are closed and an unfinished link shows its text, so partial syntax does not flash as raw text. An open code fence needs no repair: CommonMark runs it to the end of the block. Repair never applies to final blocks.
4. **Sanitize.** Raw HTML renders as text, except `<details>` and `<summary>`: the pair becomes a node of its own holding the summary and the blocks between, with no attribute kept but `open`. URLs are checked with micromark's `sanitizeUri`. Links navigate only to absolute `http:`, `https:`, or `mailto:` targets; otherwise their labels render as text. Image URLs still allow relative targets. Link and image nodes also carry the target as written (`source`), which only a host's own component reads. Generated code is never evaluated.
5. **Render.** The engine emits a neutral AST. The React layer maps it to elements keyed by block key. The Web Components layer maps it to DOM nodes and patches only the tail block. A host's `components` render links, images, inline code and code blocks in place of the defaults; core keeps the earlier map while a new one holds the same components, so final blocks render again only for a new component.

Code highlighting is pluggable through `highlight?: (code, lang) => Promise<Token[]>`. Code Block renders plain text until tokens resolve and discards results for outdated code. No highlighter is on by default: `./highlight/shiki` (`shiki`, an optional peer) is one a host passes in, highlighting only the last line again while code streams.

**Acceptance:** streaming a 10,000-token fixture in 20-character chunks parses only the tail block per append, and final blocks keep DOM node identity, in both render layers.

### Agent actions

- Each primitive declares `agent: { actions: [...] }` and `controlled` snapshot keys in its `definePrimitive` definition. This spec writes actions as `component.action` (for example `composer.submit`); a snapshot shows them as `component: "composer"`, `actions: ["submit"]`.
- An action is listed only while available. `composer.stop` appears only while a submission is in flight and the host supplies `onStop`. Host-callback actions (for example `message.regenerate`) appear only when the host supplies the callback. On Web Components, where a listener can't be seen, a `can-<action>` boolean attribute (for example `can-regenerate`) stands for the callback, and the callback is a DOM event.
- Actions run the same code paths as pointer and keyboard input. Change callbacks receive `details.source === "agent"` so hosts can distinguish and cancel agent changes.
- These consequential actions render `data-agent-confirm`, so `createAgent` permissions and WebMCP `registerTools` `allow` require a person: `composer.submit`, `confirmation.approve`, `confirmation.deny`, `checkpoint.restore`, `plan.accept`, `subagent.cancel`, `question.submit`, `approvalMode.setValue`, `dictation.start`, every `shareDialog` action, and the Delete button of Thread List's delete dialog (`threadList.delete` opens the dialog; only its Delete calls `onDelete`, as Checkpoint's Restore does). Confirmation's marking cannot be turned off; the others accept the primitive option `agentConfirm: false`.
- No other action renders `data-agent-confirm`, including Queue `reorder` and `remove`, Uploader `cancel` and `retry`, Attachments `remove`, and Wave 3's `suggestion.pick`, `feedback.rate`, `feedback.submitComment`, `notice.dismiss` and `setValue`. UI SDK's bridge reads the mark per component, not per action, so marking one action would gate every action of that component. A host that wants a person for any of them requires it through `createAgent`'s or `registerTools`' `allow`, and those components' docs show how.
- Every component root with a role requires an accessible name; agents address components by that label or by `ref`. Markdown and Streaming Text are content with no role, which ARIA does not let a name sit on, and offer no actions.
- Kind UI ships no agent bridge. Hosts create one with `createAgent` from `@ui-sdk/react/agent` or `@ui-sdk/web/agent`. Docs show both, plus `registerTools` for WebMCP.

## 7. Components by wave

Each wave is a minor release of `@kind-ui/agent-ui` (0.1 to 0.6) with its registry items and docs reference pages, and a docs showcase page where a scripted run shows something the pages can't (Waves 1–4). "Replaces" names the kind-ui/charts `packages/ai/src` file used as a catalog reference, kind-ui/charts#253 (unmerged), or "(new)" for new additions.

### Wave 1 (0.1): foundation

| Component | Composes (UI SDK) | Agent actions | Replaces |
| --- | --- | --- | --- |
| **Step** (+ StepList) | Collapsible, `bindPanel`, `bindFindable`, `createRovingFocus`, `createFocusRecovery`, `announce` | `expand`, `collapse` | (new base) |
| **Conversation** | Scroll Area, `createStickToBottom`, `createVirtualizer`, `createFocusRecovery`, `announce` | `scrollToEnd` | conversation |
| **Message** | Toolbar, Menu, Avatar, `createInlineEdit` | `copy`, `regenerate`, `edit`, `setBranch(index)` | message |
| **Markdown** | markdown engine | none | markdown, markdown-context |
| **Code Block** | Button, Toggle, Scroll Area, `announce` | `copy`, `toggleWrap` | markdown-code-block |
| **Markdown Table** | Scroll Area, `cellsToText` | `copy` | markdown-table |
| **Composer** | Token Input, Trigger Menu, File Input, `createInputHistory`, `isComposing`, Button | `setValue`, `insertToken`, `removeAttachment(id)`, `submit`, `stop` | prompt-input, composer-rich |
| **Attachments** | `createRovingFocus`, Button | `remove(id)` | attachments |
| **Uploader** | File Input, Progress, `announce` | `cancel(id)`, `retry(id)` | uploader |
| **Loader** | none | none | loader |
| **Thinking Indicator** | motion helper | none | thinking-dots, kind-ui/charts#253 |
| **Typing Indicator** | motion helper | none | kind-ui/charts#253 |
| **Streaming Text** | motion helper | none | kind-ui/charts#253 |

Behavior requirements:

- **Conversation:** a `role="log"` region with an accessible name. It follows the end while the reader is at the bottom. Scrolling up stops following and shows a "Jump to latest" button that announces the number of new messages; activating it scrolls to the end and resumes following. `virtualize: boolean` (default `false`) enables `createVirtualizer` with measured row heights; docs recommend it above 200 messages. Includes an empty-state part.
- **Message:** `data-role` and `data-status` attributes. When `branchCount > 1`, a branch switcher shows "n of m" with previous and next buttons. User messages edit in place with `createInlineEdit`: Escape cancels, commit calls `onEdit`.
- **Composer:** a real `<form>`. Typing `@` opens mentions and `/` opens commands through Trigger Menu; choices insert Token Input tokens. Attachments come from choose, drop, or paste through File Input, with host-supplied `accept` and `maxSize` validation errors shown inline. `submitOn: "enter" | "mod-enter"` defaults to `"enter"` (Shift+Enter inserts a newline); IME composition never submits. ArrowUp in an empty field recalls earlier prompts via `createInputHistory`. Submit snapshots the draft and blocks duplicate activation. If `onSubmit` rejects, the draft stays; when it resolves, only the submitted snapshot clears, never newer edits. Controlled (`value` + `onValueChange`) and uncontrolled (`defaultValue`) drafts are mutually exclusive. The full composer contract is in §4.1.
- **Uploader:** per-file progress, error, cancel, and retry from host-supplied state and callbacks.
- **Indicators:** `role="status"` with an accessible label (defaults: "Loading…", "Thinking…", "Typing"); visual dots are `aria-hidden`. Streaming Text fades in each appended chunk and shows an optional caret; reduced motion appends instantly.

### Wave 2 (0.2): agent activity

| Component | Composes | Agent actions | Replaces |
| --- | --- | --- | --- |
| **Reasoning** | Step, Markdown | `expand`, `collapse` | reasoning |
| **Chain of Thought** | Step, StepList | `expand`, `collapse`, `expandStep(id)` | chain-of-thought |
| **Tool** | Step, Code Block, Markdown | `expand`, `collapse`, `copyInput`, `copyOutput` | tool |
| **Task** | Step, `createRovingFocus` | `expand`, `collapse` | task |
| **Plan** | Step, StepList, Progress | `expand`, `collapse`, `accept` | plan |
| **Queue** | Collapsible, `createReorder`, `createRovingFocus`, `reorderMessage` | `reorder(id, index)`, `remove(id)` | queue |
| **Subagent** | Step, StepList, Avatar | `expand`, `collapse`, `cancel` | agent-run |
| **Status** | `announce` | none | status |

Behavior requirements:

- **Reasoning:** the title reads "Thinking" while streaming and "Thought for N s" when done. Auto open and close follow Step.
- **Tool:** the header shows tool name and status. Content shows input (labeled "Partial" while `input.state === "streaming"`), output, or error. In this wave `approval.state` renders as status; approve and deny controls arrive with Confirmation in Wave 3. Concurrent tools update independently by `toolCallId` without resetting each other's open state.
- **Plan:** ordered items with per-item status and overall Progress. `accept` appears only when the host supplies `onAccept`.
- **Queue:** pending and completed sections. Reorder and remove appear only when the host supplies `onReorder` / `onRemove`; reordering works by pointer and keyboard and is announced.
- **Subagent:** nested steps and a result section; `cancel` appears only when the host supplies `onCancel`.
- **Status:** a compact badge with icon and text for run status; announces changes politely.

### Wave 3 (0.3): human input

| Component | Composes | Agent actions | Replaces |
| --- | --- | --- | --- |
| **Confirmation** | Button, Textarea, `announce` | `approve`, `deny(reason?)` | confirmation |
| **Question** | Radio, Checkbox, Textarea, `createRovingFocus` | `select(questionId, value)`, `setText(questionId, text)`, `submit`, `skip` | question |
| **Checkpoint** | Button, Tooltip, Alert Dialog | `restore` | checkpoint |
| **Model Selector** | Combobox, `fuzzyScore`, `matchSegments` (Picker from Wave 5) | `setValue` | model-selector |
| **Reasoning Effort** | Segmented Control | `setValue` | kind-ui/charts#253 |
| **Suggestion** | Carousel, Button | `pick(id)` | suggestion |
| **Context Meter** | Meter, Popover (opens on hover, focus, and press) | `open`, `close` | context |
| **Feedback** | Toggle, Popover, Textarea | `rate("up" \| "down" \| null)`, `submitComment` | feedback-bar |
| **Notice** | Button, `announce` | `dismiss` | callout |
| **Guardrail Notice** | Notice, Collapsible | `dismiss`, `expand`, `collapse` | kind-ui/charts#253 |

Behavior requirements:

- **Confirmation:** bound to `approvalId` and `generation`. Activation disables both choices synchronously. `submit-failed` re-enables them while the request is current. Results for a replaced generation, an unmounted component, or a host-resolved request are ignored. Only host-supplied choices render; `auto` approvals render as status. Tool embeds Confirmation when `call.approval` is present. With the `reason` option, a Textarea shows above the choices from the start and Deny sends its text (an agent's `deny(reason)` fills it); there is no second step. Confirmation announces "Decision not sent" on `submit-failed` and the recorded outcome on `responded` or `auto`. The full approval contract is in §4.1.
- **Question:** single choice, multiple choice, and free text, as one question or a sequence. A sequence is one form with each question in its own fieldset and one Submit, so no required question hides on a later page. `submit` is disabled until required answers exist; `skip` appears only when the host supplies `onSkip`.
- **Checkpoint:** `restore` opens an Alert Dialog before calling `onRestore`, whether a person or an agent runs it; only the dialog's Restore button calls `onRestore`.
- **Model Selector:** grouped options with fuzzy search and match highlighting. Reasoning Effort is a separate component placed beside it.
- **Context Meter:** Meter shows used and total tokens with accessible value text; a Popover that opens on hover, focus, and press lists input, output, reasoning, and cached tokens and cost when supplied. (A Hover Card needs a link as its trigger, and touch and screen reader users may never open it.)
- **Feedback:** `rate` toggles thumbs up or down; `submitComment` sends the optional comment through `onComment`. An "Add a comment" button appears once a rating is set and the host supplies `onComment`, and opens a Popover with a Textarea; rating never opens a popup by itself.
- **Notice:** variants `info`, `success`, `warning`, `error`; `dismiss` appears only when the host supplies `onDismiss`. Dismiss moves focus to the host's `focusFallback`, else the next focusable element after the notice, plays the `"fade"` exit, then calls `onDismiss`; the host removes the notice. A notice the host removes without Dismiss leaves at once. Guardrail Notice adds a policy reason and an optional expandable detail, and uses `role="alert"` only when the outcome blocks the response.

### Wave 4 (0.4): artifacts and developer output

| Component | Composes | Agent actions | Replaces |
| --- | --- | --- | --- |
| **Sources** | Collapsible | `expand`, `collapse` | sources |
| **Inline Citation** | Popover (opens on hover, focus, and press), Carousel | `open`, `close`, `next`, `previous` | inline-citation |
| **Document** | Toolbar, Scroll Area | `copy`, `download`, `expand`, `collapse` | document |
| **Generated Image** | Dialog (`createPopup` with `dialogPreset`), Progress | `open`, `close`, `download` | generated-image |
| **File Tree** | Tree, `treeFromPaths`, `createTypeahead` | `expand(path)`, `collapse(path)`, `select(path)` | (new) |
| **Terminal** | Step, Scroll Area, `createStickToBottom`, `createVirtualizer`, `ansi-sequence-parser` | `expand`, `collapse`, `copy` | (new) |
| **Stack Trace** | Step, `createRovingFocus`, `stacktrace-parser` | `copy`, `toggleLibraryFrames`, `openFrame(index)` | (new) |
| **Test Results** | Step, Tree, Segmented Control | `setFilter(status)`, `expand(id)`, `collapse(id)` | (new) |
| **Transcript** | `createRovingFocus`, `createVirtualizer`, `fuzzyScore`, `matchSegments` | `search(text)`, `seek(segmentId)` | transcript |
| **Selection** + **Action** | Selection: Toolbar, `position`, `bindLayer`. Action: Step | Selection: `run(actionId)`, `dismiss`. Action: `expand`, `collapse` | selection, action |

Behavior requirements:

- **Inline Citation:** the primitive owns its card through `createPopup` with Context Meter's preset (a Popover that also opens on hover and focus, after a hover card's delays), since a citation whose source has no `url` has no link to be a Hover Card's trigger. It opens on hover, focus, and press; `open`/`onOpenChange` reach a web host, and the agent's `open` and `close` act directly.
- **Document:** `format` is `"markdown"` (the Markdown view), `"code"` (Code Block with `language`) or `"text"` (a wrapped `<pre>`); no HTML, PDF or image previews. `download` appears only when the host supplies `onDownload` (web: `can-download`), as one toolbar button per format in `downloads`; the component never fetches or builds a file. The preview stays in the page, clipped to `--kind-document-max-height` in a Scroll Area, and expands to its full height.
- **Generated Image:** the host's `status` is `generating` (with optional `progress`, 0 to 100, and `preview`, a partial image's URL), `ready` or `error`; once `ready`, the component adds explicit `loading` and `loaded` states from the image's `load` and `error`. The frame keeps the size `width` and `height` give it (as `aspect-ratio`) in every state, so nothing moves when the image arrives. A preview shows blurred under a shimmer; reduced motion drops the shimmer and the blur's transition. The zoom Dialog restores focus on close. `download` appears only when the host supplies `onDownload` (web: `can-download`).
- **File Tree:** change badges (`added`, `modified`, `deleted`, `renamed`) and added and removed line counts come from data, read as words; a folder shows the most significant change inside it as a dot. `select` calls `onSelect`. UI SDK Tree's own typeahead (`createTypeahead`) moves focus by name.
- **Terminal:** `ansi-sequence-parser` turns ANSI SGR codes into styled spans (never HTML), streaming across chunks: the 16 named colors as `--kind-ansi-*` tokens, 256-color and truecolor, bold, dim, italic, underline, strikethrough, inverse and reset. Every other escape (cursor moves, erase, OSC titles and links) is dropped, never shown or run. A lone `\r` rewrites its line from the start, so a progress bar shows its last state; `\r\n` is a newline. Output follows the end like Conversation. Shows the exit code when present.
- **Stack Trace:** takes `frames` as data, from any language, or `stack` text, which `stacktrace-parser` reads (V8, SpiderMonkey and JavaScriptCore formats); a line it can't read stays as a raw frame. A frame is a library frame when the host says so, else when its file is under `node_modules/` or starts with `node:` or `internal/`. Library frames are collapsed by default; `openFrame` appears only when the host supplies `onOpenFrame`.
- **Test Results:** pass, fail, and skip counts; failures embed Stack Trace.
- **Transcript:** speaker-attributed, time-coded segments with word highlighting driven by host-supplied `currentTime`; `seek` calls `onSeek`. The segment at `currentTime` has `aria-current` and its word `data-current`; while `follow` is on (the default) and focus isn't inside the transcript, a new current segment is scrolled into view through `createVirtualizer`'s `scrollToIndex`. `search(text)` shows only the segments whose text or speaker matches (`fuzzyScore` above zero, in time order) and marks the matches with `matchSegments`; clearing it shows every segment again and keeps focus on the segment it was on.
- **Selection:** a floating toolbar anchored to the current text selection inside its root; Escape and outside press dismiss it. It's an internal Toolbar placed with `position` against the selection's range and registered with `bindLayer` (non-modal), not `createPopup`, which needs a trigger element. The root reads the selection on its own `pointerup` and `keyup`, so no document listener is needed. A selection that reaches outside the root shows no toolbar. The toolbar never takes focus when it appears; it sits in the DOM right after the root's content, so Tab from a keyboard selection reaches it.

### Wave 5 (0.5): composer controls

| Component | Composes | Agent actions | Replaces |
| --- | --- | --- | --- |
| **Picker** | Popover (`createPopup`), Command | `open`, `close`, `setValue(value)`, `run(actionId)` | (new base) |
| **Add Menu** | Menu | `open`, `close`, `run(id)` | (new) |
| **Settings Menu** | Menu, Switch's look | `open`, `close`, `toggle(id, on?)`, `setValue(id, value)` | (new) |
| **Approval Mode** | Menu | `open`, `close`, `setValue(mode)` | (new) |
| **Model Control** | Settings Menu (`settingsBase`), Menu | `open`, `close`, `toggle(id, on?)`, `setValue(id, value)`, `setModel(id)`, `setEffort(level)`, `run(actionId)` | (new) |
| **Context Bar** | `createRovingFocus`, `createFocusRecovery`, Popover (`createPopup`) | `remove(id)`, `open`, `close` | (new) |
| **Dictation** | `announce`, `createFocusRecovery`, `core/dictation.ts` | `start`, `stop`, `cancel` | (new) |

Wave 5 also rebuilds **Model Selector** on Picker (it keeps `setValue` and gains `run`), gives **Message** a regenerate-with menu (`regenerate(optionId?)`), and gives **Composer** draft restore (`discardDraft`) and a narrow-screen layout.

Behavior requirements:

- **Every Wave 5 popup** is the primitive's own (`createPopup`), so `open`/`onOpenChange` reach a web host, and takes `presentation: "auto" | "popover" | "sheet"` (default `"auto"`: a bottom sheet on small touch screens). Composed UI SDK parts carry `data-agent-hidden`, so each component is one agent entry.
- **Picker:** a trigger named by its `label` and the chosen item opens a popup holding UI SDK Command: a search field (focused on open) with fuzzy ranking and match marks, items with an icon, a label and an optional description line and trailing `meta`, sections from `group`, a check mark on the chosen item, footer `actions` in the same list, and rows with `items` that open a page (Backspace in the empty search or Escape goes back). Choosing an item sets `value` and closes; choosing an action calls `onAction`. Work in, project and branch pickers are Picker with their own items.
- **Model Selector:** Picker over `models`, keeping 0.4.0's per-model `icon`; `actions` adds rows like "More models", and `pages: "groups"` puts each provider on its own page.
- **Add Menu:** a Menu of grouped entries with icons and descriptions; an entry with `items` is a submenu, as a plugin's commands are. `run` calls `onAction`.
- **Settings Menu:** toggle rows are Menu checkbox items drawn as switches that keep the menu open; value rows are submenus holding a radio group, showing the current value. Changes report the row's id.
- **Approval Mode:** a Menu radio group of modes with descriptions; a `danger` mode has a warning mark and words, not only a color; an optional header link is a menu item. `setValue` needs a person while `agentConfirm` is on (default).
- **Model Control:** one trigger, "<model> · <effort>", opening a Settings Menu whose Model and Effort rows are submenus of radio items with a check on the chosen one, between the host's toggles and its choices. The Model submenu lists models under their group with their icons and footer actions like "More models"; levels a model doesn't support (`ModelOption.efforts`) are dimmed and can't be chosen, and the effort falls back to the highest supported level at or below it.
- **Context Bar:** chips in one row, one Tab stop with arrow keys, removable by Delete/Backspace or their pointer control; chips past the row's width go behind a "+N" button whose popover lists them. Adding or removing a chip never moves content below the bar.
- **Dictation:** a mic button starts a host-supplied `DictationSource`; while listening it shows a waveform from the source's levels with Stop and Cancel; Stop inserts the final text once through `onText`, never interim text, and a Dictation inside a Composer adds it to the draft unless `onText` cancels; inside a Composer the mic sits in the actions row and, while listening, the waveform, Cancel and Stop take the editor's and controls' places without resizing the box; Cancel inserts nothing; errors (unsupported, microphone blocked) show their words and are announced. No source ships enabled: `createSpeechDictation` (Web Speech API, which may send audio to the browser's speech service) is opt-in.
- **Message regenerate-with:** with `regenerateOptions`, Regenerate becomes a menu whose first item is "Try again"; `onRegenerate` receives the option's id, `undefined` for "Try again".
- **Composer:** `draftKey` with `draftStorage` restores an uncontrolled draft (§4.1) and shows "Draft restored" with Discard. Below `--kind-composer-compact-width` its controls row wraps under the editor and labelled triggers show only their icon, keeping their names.

### Wave 6 (0.6): thread and shell

| Component | Composes | Agent actions | Replaces |
| --- | --- | --- | --- |
| **Thread List** | `createGridFocus`, `createTypeahead`, `createVirtualizer`, Menu (`menuBase`, one menu for every row), `createInlineEdit`, Alert Dialog | `select(id)`, `newThread`, `rename(id, title)`, `pin(id, pinned?)`, `share(id)`, `delete(id)` | (new) |
| **Thread Search** | Dialog (`createPopup` with `dialogPreset`), Command (Picker's rows) | `open`, `close`, `search(text)`, `select(id)` | (new) |
| **Sidebar** | Resizable, Drawer, `@ui-sdk/core/shortcuts` | `open`, `close` | (new) |
| **Conversation Search** | Input, `matchRanges`, Conversation's controller, the CSS Custom Highlight API (§2) | `search(text)`, `next`, `previous`, `close` | (new) |
| **Day Separator** | `@ui-sdk/core/date` | none | (new) |
| **Connection Status** | `announce`, the status mark | `retry` | (new) |
| **Share Dialog** | Dialog (`createPopup` with `dialogPreset`), Segmented Control, Input, `createPendingAction` | `open`, `close`, `setVisibility(value)`, `createLink`, `copyLink`, `revoke` | (new) |

Launcher, planned for this wave, was dropped by the user.

Wave 6 also gives **Message** its author, time and outcome (`retry`, `continue`) and **Conversation** its loading, error and empty states (`retry`) and search marks.

Behavior requirements:

- **Thread List:** a `nav` named by its `label` holding a grid with one Tab stop: each thread is a row of its link (the current one `aria-current="page"`) and its More button; Up and Down move between threads, Left and Right between the link and More, Home, End and typeahead as a grid's. Pinned threads come first, then the rest grouped by `updatedAt` (Today, Yesterday, Previous 7 days, Previous 30 days, then months and years, in the host's `locale` and `timeZone`), or by the host's `group`. Each row has one menu (Rename, Pin or Unpin, Share, Delete: each present only with its callback), opened by the row's More button, Shift+F10, the context-menu key or a right-click. Rename edits in place (Enter commits, Escape cancels). Delete asks in an Alert Dialog first, for a person and an agent alike. A running, waiting or failed thread shows the status mark and its words; an unread one says so. Long histories are always virtualized and ask the host for more (`onLoadMore`) near the end.
- **Thread Search:** a dialog holding a search field and the threads as Command rows, pinned first and then grouped as Thread List groups them, with the matched text marked in titles and snippets. It filters locally by default; with `filter: false` the host searches and passes `status` while results load. Enter on a row calls `onSelect` and closes. An optional `shortcut` (like `mod+k`) opens it.
- **Sidebar:** a side panel (`side: "start"` for a thread list, `"end"` for an assistant beside the host's page) beside the host's content, resized by its handle (the window splitter pattern) between `minSize` and `maxSize`, collapsed and restored by its trigger, Enter on the handle or an optional `shortcut`, with its layout saved to host-chosen storage. Below `overlayBelow` it is a Drawer from the same side over the page instead; the panel's content remounts at that switch, as UI SDK's responsive recipe says, so hosts keep state above it.
- **Conversation Search:** a `search` region with a field, "N of M", Previous, Next and Close, over the host's message texts (Markdown is read as the text it renders). Enter and Shift+Enter move between matches; moving to a match scrolls its message into view through the Conversation's controller, virtualized or not, and paints every match in view with the current one stronger. The Conversation shows a mark beside its scrollbar for each message with a match. Escape clears and closes, returning focus to where it was. The count is announced after typing pauses, never per key. It never takes the browser's find shortcut unless the host passes one.
- **Day Separator:** a heading between messages of different days that reads "Today", "Yesterday", a weekday within the week, or the date, in the host's `locale` and `timeZone`, with a `<time datetime>`. Server markup shows the date; the relative word replaces it once it binds.
- **Connection Status:** a pill over the top of the conversation, taking no room and not a live region (it announces through `announce` only), for `connecting`, `reconnecting` (with a countdown from `retryAt` that is never announced per second), `offline` and a stream being resumed; Retry appears only with `onRetry`. It announces the connection lost and back, and leaves once `online`.
- **Share Dialog:** a dialog choosing who can open the conversation ("Only you" or "Anyone with the link"), creating the link through the host (`onCreateLink`, pending until it settles), and showing it in a read-only field with Copy, plus Revoke. It never builds a URL. Every action needs a person while `agentConfirm` is on (default). A shared, read-only conversation is a Conversation whose Messages get no action callbacks.
- **Message:** with `author` it shows the speaker's name and avatar (`continued` hides them for consecutive messages from the same author); with `createdAt` its time in a `<time datetime>`; with `durationSeconds` how long the answer took. A message with status `aborted` ends with "Stopped" and, with `onContinue`, Continue; status `error` ends with the error's words and, with `onRetry`, Retry. Each outcome is announced once, only by a message that was streaming.
- **Conversation:** `status: "loading"` shows a fixed-height skeleton in the rows' place; `"error"` shows the failure's words and, with `onRetry`, Retry; the empty part gains a title and a description for a welcome, with suggestions below as the host chooses.

Component count: 13 + 8 + 10 + 10 + 7 + 8 = 56 rows, with Selection and Action counted as one family.

### Framework layers (0.7)

Every component above, and the 24 internal wrappers they compose, gains Vue, Svelte and Solid render files (plan: `docs/superpowers/plans/2026-11-20-agent-ui-framework-layers.md`). No behavior, option or action changes: the layers call `createParts` on the same primitives, and a bug a layer finds is fixed in core. Parity is tested: each layer exports the same parts as React, and each fixture case renders the same roles, `aria-*` and `data-*` attributes, classes and text as React's at rest and after its interaction. Every browser spec runs on each layer once its components are ported; each layer server-renders and hydrates every case without a mismatch; agent snapshots list the same components, names and actions in every layer. Hosts create the agent bridge with `createAgent` from `@ui-sdk/<framework>/agent`.

## 8. Accessibility requirements

These apply to every component:

- Keyboard-only paths for every action, following the conventions of the UI SDK components it composes.
- An accessible name on every root; agent snapshot labels come from the same names.
- Polite announcements at terminal transitions only; never token by token.
- Focus moves only in response to a person or agent action, or where the pattern requires it (dialogs).
- Color is never the only status signal; every status has an icon and text.

## 9. Distribution and release

### 9.1 npm package

`@kind-ui/agent-ui` ships the exports in §3. The package starts private at `0.0.0` and becomes public at 0.1 only with explicit publication authorization. Each wave is one minor release (0.1 to 0.6), and the framework layers are 0.7. Before 1.0, breaking API changes increment the minor version and compatible fixes increment the patch version.

### 9.2 Registry

Styled React and Web Components ship as copy-in shadcn registry items from this repository's own registry. Nothing extends or imports the kind-ui/charts registry.

- `registry/catalog.mjs` lists every item. `scripts/build-registry.mjs` reads it, stages item files, and runs a pinned `shadcn` CLI `build` executed ephemerally (not added to the dependency tree), writing the flat served catalog (`registry.json`) and per-item payloads (`<name>.json`) to `artifacts/registry/r/`.
- Item names are `<component>` for React, `<component>-web` for Web Components, and `<component>-vue`, `<component>-svelte` and `<component>-solid` for the 0.7 layers (for example `composer`, `composer-web` and `composer-vue`), with no product prefix. A layer lists the components it ships in `registry/layers/<layer>.mjs`. Consumers address them through the registry namespace (for example `@kind-ui/composer`).
- Internal general components ship as hidden `internal-<name>` items (for example `internal-button`), referenced through `registryDependencies` and excluded from docs listings.
- Item names must be unique across the shared `@kind-ui` namespace, which also holds charts' items (§9.6). The build fails on duplicate names within this catalog; the release and the kindui.dev deployment fail on collisions with charts' items.
- Item files are copied byte-for-byte from `packages/agent-ui/src/<layer>/` (`react`, `web`, `vue`, `svelte`, `solid`), with targets `@ui/<path>` for React and `@ui/<layer>/<path>` for the others. The build fails if a staged file differs from its source.
- Items pin `@kind-ui/agent-ui`, `@ui-sdk/core`, and their layer's `@ui-sdk/<framework>` to exact versions; the framework itself (React, Vue, Svelte, Solid) is the consumer's. The build fails when the catalog's `@kind-ui/agent-ui` version differs from `packages/agent-ui/package.json`, or when an item's `@ui-sdk/*` version differs from the package's `@ui-sdk/core` pin.
- The item `css` field registers `@kind-ui/agent-ui/styles.css` (theme tokens and Tailwind v4 source registration) for the standard `src/`, `app/`, and `src/app/` stylesheet locations. Consumers with other layouts import it from their own stylesheet. Existing consumer theme variables remain authoritative.
- The pinned `shadcn` CLI installs Vue, Svelte and Solid items too: a Vite app for any of them needs only a `components.json` like a React app's (`tsx: true`, `aliases.ui: "@/components/ui"`, the `@kind-ui` registry) and a `@/*` path alias, so no framework port of the CLI is used. It copies `.ts`, `.tsx` and `.svelte` files unchanged, imports included. `check:registry-consumers` installs every visible item of each layer into a Vite app of its framework, builds it and renders it.
- Catalog file entries omit `content`; item payloads include source content. The catalog conforms to the official shadcn registry schema.
- The build output is served from kindui.dev as described in §9.6. Submitting the namespace to the shadcn directory is not part of any build or check.

### 9.3 Changesets and release workflow

- **Changesets.** `.changeset/config.json` uses base branch `main` and public access. User-facing package changes require a reviewed changeset. Documentation, CI, and development-only changes need none. Ordinary merges never bump versions.
- **Version PR.** `.github/workflows/version.yml` runs on pushes to `main` with pending changesets and opens a draft version PR that updates `packages/agent-ui/package.json`, its changelog, and the lockfile.
- **Release.** `.github/workflows/release.yml` runs when a merged version PR changes `packages/agent-ui/package.json` on `main`, or by manual dispatch with the expected version and dist-tag. It is guarded by `github.repository == 'kind-ui/agent-ui'` and runs four jobs in order:
  1. **Plan:** confirm a reviewed Changesets version transition exists.
  2. **Validate:** `npm ci`, `npm audit --audit-level=high --include=dev`, install Chromium, `npm run check`, and retain the tested tarball as a workflow artifact.
  3. **Verify:** recompute the retained tarball's SHA-256 and integrity, confirm it matches the expected version, and check whether that version already exists on npm with matching integrity.
  4. **Publish:** in the protected `npm-release` environment with `id-token: write`, publish the exact verified tarball with `npm publish <tarball> --ignore-scripts --access public --tag <dist-tag>` (no repacking), then confirm the public integrity matches. A final job records the version and checksums in a GitHub release.
- CI success alone does not authorize publication. Publishing requires the `npm-release` environment approval and npm trusted publishing configured for `kind-ui/agent-ui` on the `@kind-ui` scope.

### 9.4 CI

`.github/workflows/ci.yml` runs on pull requests and pushes to `main`, on Node 22 with npm 11.9.0, with third-party actions pinned by commit SHA and read-only `contents` permission:

| Job | Runs |
| --- | --- |
| Fast | `npm ci`, `npm audit --audit-level=high --include=dev`, `npm run check:fast` |
| Packed | `npm run check:packed`; uploads the tarball and registry consumer evidence |
| Browser | Installs Chromium and runs `npm run test:browser`, sharded; uploads Playwright traces and screenshots on failure |
| All checks | Required status. Fails unless every job above succeeded |

All jobs run on every change; this repository has one product, so there is no path-based job selection.

### 9.5 Docs site

`apps/docs` gains one reference page per component covering exports, options, state ownership, callbacks, errors, keyboard behavior, agent actions, tested versions, and runnable React examples with Vue, Svelte and Solid code tabs beside them (0.7; the preview stays React and the parity tests cover the rest), plus one showcase page per wave. Pages ship in the same wave as their components. The site's build is `npm run build:docs`, with base path `/agent-ui/`; it is served as described in §9.6.

### 9.6 Hosting

Decision: the docs site and registry are served from kindui.dev, and the registry shares the existing `@kind-ui` shadcn namespace with charts.

| Output | Built by | Served at |
| --- | --- | --- |
| Docs site | `npm run build:docs` (base path `/agent-ui/`) | `https://kindui.dev/agent-ui/` |
| Registry items | `npm run build:registry` → `artifacts/registry/r/<name>.json` | `https://kindui.dev/r/<name>.json`, beside charts' items |
| Registry catalog | `npm run build:registry` → `artifacts/registry/r/registry.json` | Merged with charts' items into the single `https://kindui.dev/r/registry.json` |

Consumers install with the existing namespace, for example `npx shadcn@latest add @kind-ui/composer`.

- **Handoff.** After a successful publish, the release workflow (§9.3) builds the docs site and registry from the released commit and attaches them as one `agent-ui-site-<version>.tar.gz` asset, with its SHA-256, to the GitHub release. The served docs and registry therefore always match a published npm version.
- **Deployment.** The kindui.dev deployment is owned by kind-ui/charts. It downloads the asset from the latest kind-ui/agent-ui GitHub release, verifies the checksum, serves the docs under `/agent-ui/`, copies item payloads into `/r/`, and merges both catalogs into one `registry.json`. Making that change to the kindui.dev deployment is a task in kind-ui/charts, required before the 0.1 release.
- **Collisions.** The release workflow's validate job fetches `https://kindui.dev/r/registry.json` and fails if any agent-ui item name matches a live catalog item that is not listed in the previous agent-ui release's catalog, meaning a charts item. The kindui.dev deployment also fails on duplicate names when merging. Neither repository silently overwrites the other's items.

## 10. Testing

| Layer | What | Where |
| --- | --- | --- |
| Core unit | Keyboard, focus, state transitions, Step auto open/close, composer draft snapshots, approval generations, markdown block finality, repair, URL sanitizing, ANSI parsing, adapter mapping | `packages/agent-ui/tests/core/`, with `@ui-sdk/core/testing` and `node --test` (`npm run test:unit`) |
| Browser | Each component in the React, Web Components, Vue, Svelte and Solid fixtures (a layer runs the specs its manifest lists), plus React-to-layer parity and per-layer hydration (0.7): rendering, keyboard-only paths, axe scan (`@axe-core/playwright`), streaming, scroll following | `tests/browser/wave-<n>/`, run by `playwright.config.mjs` projects per wave and render layer (fixed port, Chromium, Vite fixture web server) |
| UI SDK usage | Static check: every public component in `src/core/<component>/` is a `definePrimitive` result, every render file under `src/react/` and `src/web/` (including `internal/`) uses `createParts` or wraps a UI SDK component, and no file outside the exception list in §2 "Building on UI SDK" contains hand-written focus, key, scroll, or ARIA code. Runtime proof: the per-component `createAgent` snapshot test (next row), since the bridge registers only UI SDK primitives. | `scripts/check-ui-sdk-usage.mjs` (part of `npm run lint`) |
| Agent actions | For each component, the `createAgent` snapshot lists the expected actions and keys; `act` runs each action and the resulting state matches; `data-agent-confirm` steps are refused without approval | Browser specs, both render layers |
| Reduced motion | Each animated component under `reducedMotion: "reduce"` runs no transform or height animation and reaches its final state | Browser specs |
| Types | Consumers compile under NodeNext and Bundler resolution; a core consumer compiles and runs without `ai`; the adapter compiles against pinned `ai` types | `tests/types/`, included in `npm run typecheck` |
| Packed package | `npm pack` tarball exports resolve; `core` has no React or `ai` runtime import; CSS is included; `publint` and `@arethetypeswrong/cli` pass; a clean consumer installs the tarball without `ai` and imports every entry | `scripts/check-package.mjs` (`npm run check:package`) |
| Size | Each public JS entry, bundled with its dependencies, minified and gzipped, stays within its limit | `size-budget.json`, `scripts/check-size.mjs` (`npm run check:size`) |
| Count budgets | DOM writes, renders, parts notified, layout reads and markdown parses per streamed delta stay within fixed counts at 10 and 500 rows; mounting and unmounting Conversation leaves no DOM nodes or listeners | `tests/browser/wave-1/budgets.spec.ts` |
| Registry consumers | Each wave's items install from the local registry build and local tarball into clean Vite React, Web Components, Vue, Svelte and Solid consumers, then build and render; installed `@ui-sdk/*` and `@kind-ui/agent-ui` versions match the pins | `scripts/check-registry-consumers.mjs` (`npm run check:registry-consumers`) |

Tests use fixtures and explicitly resolved deferred promises; no live services and no timing sleeps. Accessibility automation is supplemented by manual keyboard and screen-reader review of each wave's fixtures before release.

## 11. Migration and cleanup

`@kind-ui/ai` and `@kind-ui/primitives` in kind-ui/charts are private at `0.0.0` and unpublished, so removing them breaks no external users. Their cleanup is a separate task in kind-ui/charts and is not gated on any agent-ui wave.

1. **Cleanup in kind-ui/charts (separate PR in that repository, any time):** delete `packages/ai` and `packages/primitives`; their scripts (`scripts/check-ai-package.mjs`, `scripts/check-primitives-package.mjs`, `scripts/build-primitives-registry.mjs`); their Playwright configs (`playwright.ai-*.config.mjs`, `playwright.primitives.config.mjs`) and tests and fixtures; their `package.json` script entries and the references in aggregate scripts (`build`, `test:unit`, `check:types`, `check:packed`); their CI artifact paths; their docs and showcase pages; and `docs/ai-foundations.md`, replaced by a pointer to this spec. After cleanup, kind-ui/charts covers charts only.
2. **Close kind-ui/charts#253** with a comment linking this spec. Its components are rebuilt here: ThinkingIndicator, StreamingText, and TypingIndicator in Wave 1; ReasoningEffort and GuardrailNotice in Wave 3.
3. **Superseded branch:** the kind-ui/charts branch `bhaveshchow20-agent-ui-design-spec`, which held the earlier monorepo version of this spec, is superseded by this document and is not merged.

## 12. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| UI SDK is beta (released 2026-11-12) | Breaking changes, missing behaviors, bugs | Exact pins on every `@ui-sdk/*` package; upgrades are separate PRs with full checks; Kind primitives wrap UI SDK so consumers see Kind's contract; report upstream bugs instead of forking |
| Web Components light-DOM rendering | Tailwind utilities cannot style shadow DOM parts | Wave 1 builds the Composer Web Component first and proves light-DOM rendering with `@ui-sdk/web` `createParts`; if it fails, Wave 1 stops and this spec is revised before other components start |
| Streaming Markdown engine | Correctness, performance, and security | Reuse mdast/micromark parsing; tail-only parsing; finality and sanitizer tests; the 10,000-token acceptance test in both render layers |
| Motion helper | Exit and layout bugs across frameworks | Small helper over UI SDK `animateIn` / `animateOut` and `motion` `animate`; interruption and reversal tests; a reduced path for every animation |
| Virtualization with streaming rows | Scroll jumps or lost reader position | `virtualize` is opt-in; browser tests stream into the last row while scrolled up and assert a stable position |
| Three more render layers (0.7) | Parity drifts; a framework package lags `@ui-sdk/react` | Mechanical parity tests (exports and rendered trees against React); every spec runs per layer; Solid 2 and UI SDK's framework packages are young, so gaps are reported upstream and recorded in AGENTS.md "UI SDK API notes" |
| Scope of 41 components | Waves slip | Waves ship independently; a wave's checks pass before the next wave starts |
| New repository tooling | Wave 1 also carries workspace, CI, and release setup | The Wave 1 foundation PR lands tooling with the Step and Composer primitives only; later Wave 1 components follow in their own PRs |

## 13. Open questions

None. Registry and docs hosting, formerly open, is decided in §9.6.
