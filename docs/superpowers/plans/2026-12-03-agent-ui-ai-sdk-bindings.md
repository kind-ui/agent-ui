# Agent UI AI SDK bindings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Each task is one session and one PR.

**Goal:** Pass the AI SDK chat object from any framework straight into Agent UI. Approval policies (with scope and expiry) drive Confirmation, and a typed tool renderer registry picks each call's component. This is direction features 1 to 3.

**Architecture:**

- A framework-free core in `packages/agent-ui/src/adapters/ai-sdk/` (`createChatView`, `ChatLike`, the approval mapping, `createApprovalRules`, `toolApprovalWithRules`) holds every behavior. It imports only `ai` types.
- Each render layer gets an `ai-chat` registry item that wraps the core in the framework's reactivity and composes existing components.
- Solid and Web Components add a `createChat` on `AbstractChat`.
- Nothing adds a primitive, token or stylesheet.

**Tech Stack:**

- AI SDK: `ai@7.0.173` (peer `>=7.0.173 <8`, optional), `@ai-sdk/react@4.0.177`, `@ai-sdk/vue@4.0.173`, `@ai-sdk/svelte@5.0.173`.
- Testing: `ai/test`'s `MockLanguageModelV4` with `DirectChatTransport` and `ToolLoopAgent`, plus Playwright.
- Framework layers as pinned today.

**Spec:** `docs/superpowers/specs/2026-12-03-agent-ui-ai-sdk-bindings.md` (D1 to D8). Also read:

- `AGENTS.md`: Verification policy, the streaming UX checklist, "Framework layers: shared interfaces", "Registry (Task 16)" and "Docs site (Task 17)".
- `docs/design-principles.md`.
- `apps/docs/content/docs/guides/{ai-sdk-chat,tool-approvals}.mdx` and their examples, which this plan replaces.

## Global Constraints

- **One at a time.** Tasks run in order, one session each, never in parallel. Each PR is based on the previous task's branch (a linear stack). Inside a session, subagents may take one layer each once the core API is fixed; the session owner integrates the shared files once.
- **GitHub.** Actions is off. Run every check locally. Push once per task, then open one PR. On a failed push or `gh` call, stop and report it; no retries and no polling.
- **Pins.** These are exact in the docs app, the fixtures and the root dev dependencies: `ai@7.0.173`, `@ai-sdk/react@4.0.177`, `@ai-sdk/vue@4.0.173`, `@ai-sdk/svelte@5.0.173`. The package peer is `ai: ">=7.0.173 <8"`, optional (D1).
- **Layer rules.**
  - `adapters/ai-sdk` imports only `ai` types and `types`.
  - `ai-chat` render files import `@kind-ui/agent-ui/core`, `@kind-ui/agent-ui/adapters/ai-sdk`, `ai` types, their layer's packages and other Kind render files of their layer.
  - Only Solid's and Web's `ai-chat` import `ai` at runtime, for `AbstractChat`.
- **No new UI.** There is no new primitive, token, stylesheet or custom element. A missing look or behavior goes in the PR body as a component gap.
- **Tests.** Fixtures, `MockLanguageModelV4` and fixed clocks only: no live model, no key and no timing sleeps.
- **Repo hygiene.**
  - Never name an outside library or product in code, docs, tests or PRs.
  - No sparkle icons anywhere.
  - Focus rings show only for keyboard.
- **Docs.**
  - Each task has one page with tabs for React, Vue, Svelte, Solid and Web Components. Angular appears in the Web Components tab.
  - Every live example runs the code it shows, through `apps/docs/examples/guides/demo-server.ts`, which moves to `DirectChatTransport`.
  - Write with `write-docs` and `fumadocs`.
- **Ports.** Task *n* uses `KIND_FIXTURE_PORT_BASE=57n0` (Task 1 `5710`, Task 2 `5720`, …), with every layer.
- **Node.** `~/.nvm/versions/node/v22.23.5`.

## Review Focus

- **Retry after an approval.** A turn that fails after Approve continues with `sendMessage()` rather than `regenerate`, so the approval and its tool call stay on screen and the person isn't asked again. Covered by Task 1's unit table and Task 3's browser case.
- **Stop.** The stopped message reads "Stopped", and the next send clears it. Task 2.
- **Always allow is narrowed by the server.** A forged rule for a tool the server never marked `alwaysAllowable`, or that its policy denies, doesn't approve anything. Task 3's unit test sends one.
- **Expiry.** "Expired" shows on the outcome, not "Denied", and with `onExpire: "deny"` exactly one response is sent. Task 3, with a fixed clock.
- **Typing.** A misspelled tool name and a wrong input field are type errors in every layer. Task 4's `@ts-expect-error` cases.
- **Streaming cost.** A chunk among 500 messages maps one message and renders only the last row's parts. Task 2's budget case.

---

## Task routine

Every task ends with these steps.

- [ ] **Changeset.** `npm run changeset`: a minor change to `@kind-ui/agent-ui`, written for hosts.
- [ ] **AGENTS.md.** Add one bullet under "UI SDK API notes" for what this task decided that the spec doesn't say.
- [ ] **Published skill.** Update `packages/agent-ui/skills/agent-ui/references/` where the task changes how a host uses the AI SDK. Then run `npm run build:skill` if catalog entries changed.
- [ ] **Screenshots.** Take the task's docs example in light and dark, at 1280 and 390 px, with nothing focused, into `artifacts/screenshots/`. Run `web-interface-guidelines` on the render files.
- [ ] **Finish.**
  - Run `unslop`, then `expert-review` for the experts `node scripts/expert-scope.mjs --base <previous task branch>` names.
  - Then hand one `npm run check` run to a subagent, with the task's port. Expected: PASS.
- [ ] **Commit, push once, PR.**
  - Use a conventional title such as `feat(ai-sdk): chat view`, based on the previous task's branch (Task 1: `main`).
  - The PR body lists what was checked in a browser (keyboard, focus, reduced motion, light and dark) and what wasn't.

---

### Task 1: The chat view core

Spec D1, D2 (core), D3 (types), D5, D7 (unit). It also handles direction feature 5's docs link (spec §8).

**Files:**

- **Create:**
  - `packages/agent-ui/src/adapters/ai-sdk/chat.ts`: `ChatLike`, `createChatView`, `ChatView`, `ChatViewOptions`.
  - `packages/agent-ui/src/adapters/ai-sdk/types.ts`: `ToolsOf<UI>`, `ToolRendererProps<UI, Name>` types only.
  - `packages/agent-ui/tests/core/ai-sdk-chat.test.mjs`.
  - `packages/agent-ui/tests/fixtures/shared/ai-sdk.ts`: a mock agent scripted by name. It contains `MockLanguageModelV4` streams for text, reasoning, a tool call, an approval, an automatic approval, a denial, an `output-error` and a failing request, behind `new DirectChatTransport({ agent })`.
- **Modify:**
  - `packages/agent-ui/src/adapters/ai-sdk/{index,parts,approval,status}.ts`.
  - `packages/agent-ui/src/types/tool.ts`: `ToolCall<Input, Output>` and `Approval.requestReason`.
  - `packages/agent-ui/package.json`: the peer range.
  - `scripts/check-package.mjs`: compile `with-ai` against the newest `ai@7` too.
  - `tests/types/with-ai/adapter.ts`, `size-budget.json`, `apps/docs/content/docs/adapters/ai-sdk.mdx`, `apps/docs/content/docs/agents.mdx`.

Steps:

- [ ] **Failing tests first.** In `ai-sdk-chat.test.mjs`, drive a real `AbstractChat` (a plain-array `ChatState`) through the shared mock agent, and assert:
  - every D5 row;
  - `stop()` marks the last assistant message `aborted` until the next `sendMessage`;
  - retry after an approval or tool output calls `sendMessage()` and doesn't call `regenerate`, while any other failed message calls `regenerate({ messageId })`;
  - a tool part's `title` becomes the call's `title` when no `toolTitles` entry words it;
  - `isAutomatic` maps to `auto`, and `requestReason` to `Approval.requestReason`;
  - a chunk keeps every earlier `Message` object, run once each with a cloning `snapshot` and with an identity `snapshot` (spec D2).

  Run `npm run test:unit -- --test-name-pattern "chat view"`. Expected: FAIL.
- [ ] **Implement `createChatView`** as spec D2 says:
  - `read(chat)` maps the last message every read and caches earlier ones in a `WeakMap`.
  - `actions(chat)` returns `submit`, `stop`, `retry`, `approve`, `deny` and `alwaysAllow`. `alwaysAllow` approves for now, and Task 3 gives it rules.
  - `fromUIMessages` keeps its 0.9 behavior and signature.

  Re-run the test. Expected: PASS.
- [ ] **Typing.** Make `ToolCall` generic with defaults and add `ToolsOf<UI>`. In `tests/types/with-ai/adapter.ts`, a `UIMessage<unknown, UIDataTypes, InferUITools<typeof tools>>` must give `createChatView<UI>` typed calls, and `tests/types/no-ai` keeps compiling. Run `npm run typecheck`. Expected: PASS.
- [ ] **Range.**
  - Set the peer to `">=7.0.173 <8"`.
  - In `check-package.mjs`, after the pinned compile, install `ai@7` (newest) in the scratch app and compile `with-ai` again, failing on any error.
  - Run `npm run check:package`. Expected: PASS.
- [ ] **Size.** Run `npm run check:size`. Raise the adapter entry's line in `size-budget.json` once, to the measured gzip number rounded up to 0.5 KB, and note it in the PR.
- [ ] **Docs.**
  - `adapters/ai-sdk.mdx` becomes the API reference for `createChatView` and `ChatLike`, with framework tabs showing how each framework's chat goes in: React `useChat()`, Vue `useChat()`, Svelte `new Chat()`, Solid and Web "see Task 2's `createChat`" (filled in by Task 2), and Angular `new Chat()`. `fromUIMessages` stays, as the low-level path.
  - `agents.mdx` gains one paragraph linking UI SDK's "Run on your server" AI SDK recipe for giving a model `snapshot`, `act` and `query`.
  - Run `node --test scripts/tests/docs.test.mjs && npm run build:docs`. Expected: PASS.
- [ ] Task routine.

### Task 2: `ai-chat` in five layers

Spec D2 (layers), D5, D7 (browser), D8 (`guides/ai-sdk-chat.mdx`). Based on Task 1's branch.

**Files:**

- **Create:**
  - React and Vue: `packages/agent-ui/src/react/ai-chat.tsx` and `packages/agent-ui/src/vue/ai-chat.ts`.
  - Svelte: `packages/agent-ui/src/svelte/ai-chat/{index.ts,ChatConversation.svelte,ChatComposer.svelte,ChatMessageParts.svelte}`.
  - Solid and Web: `packages/agent-ui/src/solid/ai-chat.tsx` and `packages/agent-ui/src/web/ai-chat.ts`.
  - Fixture cases: `packages/agent-ui/tests/fixtures/{react,web,vue,svelte,solid}/cases/ai-chat.*`, one per layer.
  - Specs and budgets: `tests/browser/wave-6/ai-chat.spec.ts`, plus the `ai-chat` entries in `tests/browser/budgets/<layer>.ts`.
  - Registry consumers: `registry/consumers/{vue,svelte,solid}/items/ai-chat.*`, plus `ai-chat` entries in `registry/consumers/react.tsx` and `registry/consumers/web.ts`.
  - The spec sits in `wave-6/`, the newest folder every layer's Playwright projects already run, so no project is added. The Vue, Svelte and Solid manifests list it in `specs`.
- **Modify:**
  - `scripts/check-ui-sdk-usage.mjs`: the composition-file list, and `ai` type and runtime imports as spec D2 limits them.
  - Registry: `registry/catalog.mjs` (`ai-chat` items with `dependencies`) and `registry/layers/*.mjs` (the component and `wave-6/ai-chat.spec.ts`).
  - Fixture glue: `tests/fixtures/shared/parity.ts` and `scripts/tests/parity.test.mjs` (if exports need listing).
  - Tooling: `scripts/affected-specs.mjs`, `scripts/tests/ui-sdk-usage.test.mjs`.
  - Docs: `apps/docs/content/docs/guides/ai-sdk-chat.mdx`, `apps/docs/examples/guides/chat.{tsx,vue,svelte,solid.tsx,web.ts}` and `apps/docs/examples/guides/demo-server.ts` (move to `DirectChatTransport`).

Steps:

- [ ] **Guard first.** Add `ai-chat` to the composition list and test the guard both ways:
  - a composition file that writes `tabIndex` still fails;
  - a non-listed render file that imports `ai` still fails;
  - Solid's and Web's `ai-chat` may import `AbstractChat`.

  Run `npm run test:scripts`. Expected: PASS.
- [ ] **React.** `ChatConversation`, `ChatComposer`, `ChatMessageParts` and `useChatView` over `createChatView`, taking `useChat()`'s return as is. Add the fixture case `?c=ai-chat&case=<script>`, then the browser spec, which runs on React first:
  - send, stream, stop ("Stopped");
  - fail, then Retry;
  - reasoning collapses;
  - a tool streams its input, then completes;
  - a source and a file render.

  Run `KIND_LAYERS=react npx playwright test tests/browser/wave-6/ai-chat.spec.ts`. Expected: PASS.
- [ ] **The other four layers**, one subagent each, given this task's spec sections and the React file as the reference:
  - **Vue:** takes `useChat()` refs and the deprecated `Chat` through `toValue`, and uses generic `defineComponent`.
  - **Svelte:** takes `new Chat()` from `@ai-sdk/svelte`, with `generics`.
  - **Solid:** adds `createChat` on `AbstractChat` with a Solid 2 store `ChatState`. `snapshot` must unwrap the store before cloning; add a unit case for it.
  - **Web:** adds `createChat` with `subscribe`, and `bindChat(chat, { conversation, composer })` driving existing elements, returning `{ update, destroy }`.

  Each layer passes the same spec: `KIND_LAYERS=react,<layer> npx playwright test tests/browser/wave-6/ai-chat.spec.ts tests/browser/parity.spec.ts tests/browser/hydration.spec.ts`. Expected: PASS.
- [ ] **Budgets.** Stream into 10 and 500 messages per layer. A chunk renders only the last row's parts in React and Vue, and writes or re-reads only the last row's parts in Svelte, Solid and Web. Record the numbers in `tests/browser/budgets/<layer>.ts`. Run `npx playwright test tests/browser/wave-1/budgets.spec.ts`. Expected: PASS.
- [ ] **Registry.** Add the `ai-chat`, `ai-chat-vue`, `-svelte`, `-solid` and `-web` items.
  - `registryDependencies` are the components each composes.
  - Every item pins `@kind-ui/agent-ui`. Solid's and Web's also depend on `ai` at the peer range.
  - Each layer's consumer renders one item.

  Run `npm run build:registry && npm run check:registry-consumers`. Expected: PASS.
- [ ] **Docs.** Rewrite `guides/ai-sdk-chat.mdx` on the binding.
  - The install tabs add `@kind-ui/ai-chat` (per layer).
  - "Render the chat" shrinks to the binding.
  - Retry, Stop and failure behavior are described once.
  - The Web Components tab shows `createChat` and `bindChat`, plus a three-line Angular block (`effect(() => { chat.messages; chat.status; chat.error; view.update(); })`).
  - Rewrite the five `chat.*` examples to match.
  - Fill in Task 1's Solid and Web tabs on `adapters/ai-sdk.mdx`.

  Run `node --test scripts/tests/docs.test.mjs && npm run build:docs && npm run check:docs`. Expected: PASS.
- [ ] Task routine.

### Task 3: Approval policies

Spec D4, D7 (approval rows). Based on Task 2's branch.

**Files:**

- **Create:**
  - `packages/agent-ui/src/adapters/ai-sdk/rules.ts`: `createApprovalRules` and `toolApprovalWithRules`.
  - `packages/agent-ui/tests/core/ai-sdk-approvals.test.mjs`.
- **Modify:**
  - Adapter: `packages/agent-ui/src/adapters/ai-sdk/{approval,chat,index}.ts`.
  - Core: `packages/agent-ui/src/core/approval-part.ts` and `packages/agent-ui/src/core/confirmation/confirmation.ts`, where `requestReason` shows in the `riskText` place unless `riskText` is set.
  - Render layers: each layer's `ai-chat`, which passes `approvals` through and gains the Always allow props.
  - Fixtures and spec: the `ai-chat` fixture cases and `tests/browser/wave-6/ai-chat.spec.ts`.
  - Docs: `apps/docs/content/docs/guides/tool-approvals.mdx` and `apps/docs/examples/guides/agent.{tsx,vue,svelte,solid.tsx,web.ts}`.

Steps:

- [ ] **Failing tests first.** In `ai-sdk-approvals.test.mjs`, through the shared mock agent with a real `toolApproval`, cover every D4 row:
  - `requested`;
  - `auto` (approved and denied, both "automatically");
  - `submitting` while `approve`'s promise is pending;
  - `responded`, with and without a reason;
  - `expired` with `onExpire: "deny"` (exactly one `{ approved: false, reason: "Expired" }`) and `"keep"` (none), on a fixed clock.

  Also cover rules:

  - Always allow records a rule with its scope, approves the call, and sets `decision.always` and `scope`, so the outcome reads "Always allowed `run_tests` in this chat".
  - A rule's `expiresAt` drops it.
  - `revoke` removes it.
  - `storage` round-trips through a stub.

  Run `npm run test:unit -- --test-name-pattern "approval"`. Expected: FAIL.
- [ ] **Server-side check.** `toolApprovalWithRules(rules, policy)` returns a `ToolApprovalConfiguration`.
  - It approves with reason "Always allowed in this chat" only where `policy` says `user-approval` and the tool is in `alwaysAllowable`.
  - It never overrides `denied`.
  - A rule for any other tool is ignored.

  Test a forged rule both ways.
- [ ] **Implement** `rules.ts` and the mapping in `approval.ts` and `chat.ts`. Then add `requestReason` to Confirmation's state, shown where `riskText` is, with a core unit case and the existing Confirmation spec green. Run `npm run test:unit && npm run lint`. Expected: PASS.
- [ ] **Layers.** Each layer's `ai-chat` passes `approvals` and shows Always allow on tools whose renderer says `always: true`. Until Task 4 lands, a `tools` record with only `always` is accepted.
  - Extend the browser spec on every layer: Approve, Deny with a reason, Always allow then a second call approved automatically, a forced expiry, and a failed continuation that Retry continues without asking again.
  - Run `npx playwright test tests/browser/wave-6/ai-chat.spec.ts tests/browser/wave-3/confirmation.spec.ts`. Expected: PASS.
- [ ] **Docs.** Rewrite `guides/tool-approvals.mdx`:
  - the route marks tools with `toolApproval`, since `needsApproval` is deprecated, and recommends `experimental_toolApprovalSecret`;
  - the client passes `createApprovalRules`;
  - the route wraps its policy in `toolApprovalWithRules`;
  - the outcomes are shown in one table.

  The five `agent.*` examples match, and the live preview offers Always allow on one tool. Run `node --test scripts/tests/docs.test.mjs && npm run build:docs && npm run check:docs`. Expected: PASS.
- [ ] Task routine.

### Task 4: Typed tool renderers

Spec D3, D6, D7 (types). Based on Task 3's branch.

**Files:**

- **Create:**
  - `apps/docs/content/docs/guides/tool-renderers.mdx`.
  - `apps/docs/examples/guides/tools.{tsx,vue,svelte,solid.tsx,web.ts}`.
  - `tests/types/with-ai/renderers.ts`.
- **Modify:**
  - Render layers: each layer's `ai-chat` gains `defineToolRenderers`, `terminalTool`, `diffTool` and `data` renderers.
  - Registry: `registry/catalog.mjs`, since the `ai-chat` items gain `terminal` and `diff` in `registryDependencies`.
  - Fixtures and spec: the `ai-chat` fixture cases and `tests/browser/wave-6/ai-chat.spec.ts`.
  - Docs: `apps/docs/content/docs/guides/meta.json` and `apps/docs/content/docs/adapters/ai-sdk.mdx`, where `toolTitles` is documented as superseded by `heading`.

Steps:

- [ ] **Failing type tests first.** In `tests/types/with-ai/renderers.ts`, for React, Solid and the framework-free props types, each of these must be an error, through `@ts-expect-error`:
  - an unknown tool name;
  - a wrong input field in `heading`;
  - `output` read as the input type;
  - a `terminalTool` mapper returning a number for `command`.

  Vue's and Svelte's equivalents go in their layers' typecheck files. Run `npm run typecheck`. Expected: FAIL.
- [ ] **Implement `defineToolRenderers<UI>()`** in each layer. A curried form keeps the tool names inferred.
  - The keys are `heading`, `output`, `render`, `risk`, `riskText`, `always` and `hidden`, per spec D6.
  - A tool without a renderer is a plain Tool.
  - `data` renderers are typed from `DATA_PARTS`.

  Run `npm run typecheck`. Expected: PASS.
- [ ] **Presets.**
  - `terminalTool` maps `command`, `output` and `exitCode` onto Terminal, whose approval reads "Run `cmd`?".
  - `diffTool` maps `patch` or `before`/`after` and `path` onto Diff.

  Fixtures: the mock agent gains a `run_command` (approval, then output with exit code 1) and an `apply_patch`. Extend the browser spec on every layer:

  - Terminal shows "Exit 1";
  - Diff renders its file;
  - an `output` override renders inside Tool with Tool's header kept;
  - a `render` override replaces the Tool;
  - a `hidden` tool renders nothing.

  Run `npx playwright test tests/browser/wave-6/ai-chat.spec.ts tests/browser/parity.spec.ts`. Expected: PASS.
- [ ] **Docs.** Write the new `guides/tool-renderers.mdx`:
  - the registry, how typing flows from `InferUITools`, the two presets, `output` against `render`, and the fallback;
  - one live example per layer (`tools.*`) with a typed heading, a Terminal preset and an `output` override.

  Add it to `guides/meta.json` after `tool-approvals`. Run `node --test scripts/tests/docs.test.mjs && npm run build:docs && npm run check:docs`. Expected: PASS.
- [ ] Task routine.

---

## Self-Review Notes

- **Every spec decision has a task:** D1 and D2 core, D3, D5 → Task 1; D2 layers, D5 browser, D8 chat → Task 2; D4, D8 approvals → Task 3; D3 renderers, D6, D8 renderers → Task 4. D7 is in each.
- **Direction feature 5** is the one `agents.mdx` paragraph in Task 1. The WebMCP docs fix is dropped: the repo never uses `navigator.modelContext` (spec §0).
- **Features 4 and 6** have no task: each gets its own spec first (spec §8).
- **Task 2 is the largest.** If its review grows past one sitting, split it at the React/other-layers line into two stacked PRs, keeping the docs page with the second.
