# Svelte expert: decisions

What is already decided, and what is known and open. The expert never re-raises a **Settled** item as a finding.

Last reviewed: b077e9af

## Settled

- `ai-sdk-chat` `ChatPart.svelte` writes the approval props on each of its three tool branches rather than spreading a `$derived` object, so each branch reads plainly (Task 4).
- `ai-sdk-chat` is a composition file (`COMPOSITION` in `scripts/check-ui-sdk-usage.mjs`): it imports `@kind-ui/agent-ui/adapters/ai-sdk` and types from `@kind-ui/agent-ui`, beside `@kind-ui/agent-ui/core`.
- **React is the structural reference (framework layers plan D6):** parts, default children and classes match `src/react/`; renaming a part is a change to all five layers.
- **`withKindClass` wraps the component function with a props `Proxy`:** the registry ships one `kind-class.ts` per layer, which can't hold a `.svelte` file, and a proxy passes bindings, snippets and attachments through as the caller wrote them. Svelte 5 components are functions (`Component<Props>`), as `@ui-sdk/svelte`'s own generic part types declare.
- **`class` takes Svelte class values, not a state function:** `@ui-sdk/svelte` parts pass `class` through as an attribute. A state-dependent class keys on the part's `data-*` attributes, as every Kind class already does.
- **Composition is a `render` snippet:** `<StepListItem value={id}>{#snippet render({ props })}<StepTrigger {...props}>…</StepTrigger>{/snippet}</StepListItem>`.
- **A component with default children is `parts.ts`, one `.svelte` per drawing part, and `index.ts`** (Task Svelte-2): `parts.ts` holds the one `createParts` call every file of the folder shares, so nothing imports in a circle.
- **Root wrappers bind every controlled option** (`value = $bindable()`, then `bind:value` on `parts.Root`), so `bind:<key>` works on them as on a bare root (plan D5).
- **Sibling elements and blocks are written without whitespace where React's JSX has a line break** (Task Svelte-5): Svelte keeps a space there and JSX doesn't, so text and accessible names differ from React's; the line break moves inside the closing `>`.
- **Part state is read key by key:** snippet state is a `get`-only Proxy, so spreading it passes nothing.
- **Picker-based components share Picker's parts through `setPickerConfig`, and values core owns are bound to a setter that keeps nothing** (Task Svelte-3, AGENTS.md "Svelte composer controls").
- **Virtualized rows loop over indexes or ids, not row objects** (Task Svelte-6): a row that stays in view keeps its props when the virtualizer's `rows` change.
- **Every Svelte file, fixtures included, follows the sibling whitespace rule** (Task Svelte-8): text matches React's exactly but where a `@ui-sdk/svelte` template adds the space (below).
- **A component passes a host's `id` to its root part as React does** (Task Svelte-8). `@ui-sdk/svelte` no longer keys a root by its `id` since 0.1.0-beta.18, so the `rootIdGap` skips are gone.
- **Svelte-only spec skips and comparisons land in the track's PR** (Task Svelte-8, as Svelte-2, 5 and 6 did, by the coordinator's call): each is gated to the Svelte layer, so D10's shared-file rule doesn't apply to them.
- **The agent pages mirror React's** (Task Svelte-8): `cases/agent.svelte` (`all`, `wave-2` … `wave-6`, Wave 6 in `cases/agent/Shell.svelte`), with the same ids, components and callbacks.
- Everything in AGENTS.md "UI SDK API notes".

## Known and open (don't report again, check whether fixed)

- Model Selector's virtual list (Wave 13 G1): every row in view re-runs on each scroll step, from a UI SDK part-state signal (about 4.5 ms of script per step at 1,000 models).
- Data Table (GenUI G4a): a re-sort that moves a row holding focus moves it with `insertBefore`, which blurs the focused link; React, Solid and Web keep it. `data-table.spec.ts` skips that test here.
- `ai-sdk-chat`: `emptyTitle` and `emptyDescription` take strings only, not snippets.
- Send's menu leaves while the Composer stays; `composer-steer.spec.ts` checks a `running` change after that and passes on beta.17, so `ComposerSendMenu` passes part state straight through (Wave 7 layer 4).
- **`ComposerTriggerMenu` mounts its Trigger Menu with the editor again** (0.1.0-beta.25): UI SDK writes the editor's `aria-autocomplete` and `aria-haspopup` as soon as the editor is in the page since 0.1.0-beta.18, so the one-effect delay is gone.

- **UI SDK Slider renders its hidden form input after its root, not inside it as React's does** (`@ui-sdk/svelte` 0.1.0-beta.1 to beta.17, `slider/slider.svelte`). `internal-slider` isn't listed in the Svelte manifest until UI SDK matches React; no component composes it. Report upstream.
- **Wrappers join the manifest with the first component that composes them** (Task Svelte-1): by Task Svelte-7 every wrapper but `slider` (above) is listed. Their exports match React's.
- **Removing a part costs one mutation record per node of its block** (Task Svelte-7): `@ui-sdk/svelte`'s `schema-part.svelte` wraps each part's element in `{#if}` and component anchors, which Svelte removes one by one, so a leaving Conversation Search mark is about 9 records where React's is 1 (`conversationSearchType` budget: 451 writes against React's 151). Report upstream; the DOM work itself is small.
- **`@ui-sdk/svelte` runs a dropped Command row's item snippet once more after the row is gone** (Task Svelte-7), so `PickerItem` draws nothing for a row without state. Report upstream; remove the guard once fixed.
- **A UI SDK Svelte component keeps a local change to a prop that isn't bound**, so a controlled value needs a function binding. Report upstream if it's not the intended contract.
- **A part whose state changes rewrites its unchanged `style` attribute** when core or UI SDK also wrote inline styles to it (`@ui-sdk/svelte` `styleFor` against Svelte's `set_style`, still in 0.1.0-beta.17; AGENTS.md "Svelte step family"). The Tool budget allows the 11 extra writes on its first chunk, and Terminal's chunk 1. Report upstream.
- **`terminalChunk` can count one scroll's work twice** (Task Svelte-8): at 1,000 lines, the chunk that wraps the last line writes 4 nodes and reads layout 9 times, and the scroll it causes removes the first line in view with its 8 anchors (9 writes, 6 reads). That scroll usually lands in the next measurement and sometimes in the same two frames, so the budget is the sum (13 writes; 28 reads since 0.1.0-beta.17's stick to bottom runs its pass on the wrap's mutation and resize, as React's budget allows).
- **`@ui-sdk/svelte` templates keep a space React doesn't** (Task Svelte-8): after Menu's children and a Menu item's, and in Token Input, Command and Trigger Menu (seen in 0.1.0-beta.17; the space beside a hidden native input went in 0.1.0-beta.20). Pages composing them differ from React's text by those spaces only. Report upstream.
- **A Segmented Control's hidden radio gets a `checked` attribute only when a person's press renders the item again** (`@ui-sdk/svelte` 0.1.0-beta.1 to beta.17); a controller write sets only the property. Wave 6's agent spec compares Share Dialog's visibility by the items' `aria-checked` on Svelte. Report upstream.
- **`ComposerInput` binds its part only once the Token Input's editor has** (0.1.0-beta.17): `@ui-sdk/svelte`'s editor renders Svelte's anchors (`<!---->`) until it binds, and `typedBeforeBind` reads them as typed text whenever the value changed before then, so a draft the composer restored (or any controller write before the editor binds) was replaced by an empty one. `ComposerInput` hands UI SDK the input part's element without the bind's attachment until `ComposerEditorBound`, after the Token Input, has run its `$effect` and a `tick()`. Report upstream; remove once the editor ignores its own anchors.
- **A part read during a `@ui-sdk/svelte` teardown loses the instance's next prop change** (0.1.0-beta.17): Svelte re-runs deriveds with their old values in a teardown, and `usePrimitive`'s `marks` derived then records the old props as `before`, so the next change counts nothing and no part redraws (Message stayed `streaming` after going `complete` once its regenerate menu had torn down). `MessageRegenerateMenu` holds the menu props in `$state.raw` set from an `$effect.pre`, so the torn-down Menu reads no Message part state. Report upstream; any other part state spread into a nested UI SDK component that tears down while its instance lives can hit it.
- **svelte-check types part option values, callback parameters and snippet state** (0.1.0-beta.17): the annotations written on typed snippet parameters and callbacks before then are redundant but harmless.
