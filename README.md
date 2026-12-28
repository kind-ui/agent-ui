<div align="center">

# Agent UI

The interface for agents that do work, in React, Vue, Svelte, Solid and Web Components. Built on [UI SDK](https://ui-sdk.dev/docs).

[![npm version](https://img.shields.io/npm/v/@kind-ui/agent-ui?color=0368FF&label=npm)](https://www.npmjs.com/package/@kind-ui/agent-ui)
[![npm downloads](https://img.shields.io/npm/dm/@kind-ui/agent-ui)](https://www.npmjs.com/package/@kind-ui/agent-ui)
[![CI](https://github.com/kind-ui/agent-ui/actions/workflows/ci.yml/badge.svg?branch=main&event=push)](https://github.com/kind-ui/agent-ui/actions/workflows/ci.yml)
[![npm provenance](https://img.shields.io/badge/npm-provenance-2E7D32?logo=npm)](https://www.npmjs.com/package/@kind-ui/agent-ui#provenance)
[![types](https://img.shields.io/npm/types/@kind-ui/agent-ui)](packages/agent-ui/src/index.ts)
[![license](https://img.shields.io/npm/l/@kind-ui/agent-ui)](LICENSE)

[Docs](https://kindui.dev/docs/agent-ui/) · [Live demo](https://kindui.dev/docs/agent-ui/guides/coding-agents/) · [Components](#components) · [Showcases](#showcases) · [Changelog](packages/agent-ui/CHANGELOG.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme-hero-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/readme-hero-light.png">
  <img alt="A finished agent run from the Agent Activity showcase: a reasoning step, two tool calls with one approved, a completed plan, a subagent's result and a queue of follow-up prompts." src="docs/assets/readme-hero-light.png" width="576">
</picture>

</div>

Agent UI shows what an agent ran, what it changed and what it cost, and gives a person a place to step in. Pass your AI SDK chat to two components and the whole conversation renders. [Try the live demo](https://kindui.dev/docs/agent-ui/guides/coding-agents/): it replays a recorded Claude Code run in your browser, with no API key or signup.

## Features

**67 components** for AI chat and agent interfaces, each in React, Vue, Svelte, Solid and Web Components, with the same parts, options, states and styles in every framework.

### See the work

- **Coding agents.** Spread `harnessTools()` and a run through the AI SDK's harnesses (Claude Code, Codex, Cursor, OpenCode) shows its todo list as a Plan, its commands as a Terminal and its edits as a Diff, instead of tool JSON.
- **Change Review.** Under an answer that changed files, one line reads "3 files changed +12 −3" with Review, which lists the turn's files beside each file's Diff, with Keep all and Undo all.
- **Cost and usage.** Each answer can show its tokens and cost ("12.3K tokens · $0.04"), and the composer's Context Meter fills from the real usage.
- **Long threads.** A chat of 1,000 messages mounts and scrolls like one of 50, and switching back to a chat returns to the reader's place.

### Stay in charge

- **Approvals.** Drive the AI SDK's `toolApproval` with Approve, Deny and Always allow, scoped to the chat or the session, and with deadlines.
- **Steer, queue and stop.** While a turn runs, a person can steer it or queue the next message, and Stop ends the answer.
- **Resumable runs.** Connection Status shows Reconnecting, Resuming and Offline, and Retry resumes a dropped stream instead of asking the model again.
- **Agent-operable.** An agent connected with UI SDK's `createAgent` reads the same components a person sees and runs their actions, and you choose which ones wait for a person.

### Plug in what you use

- **AI SDK chat.** The `ai-sdk-chat` item takes `useChat()` in React and Vue, `new Chat()` in Svelte, and `createChat` in Solid and Web Components, and renders it with Conversation, Message, Tool and Composer.
- **MCP.** Tool Frame renders an MCP Apps view (`ui://`) in a sandbox that asks a person before the view calls a tool, sends a message or opens a link. Elicitation requests become typed forms, and Connectors lists servers with a switch per tool.
- **Your code.** The shadcn CLI copies the styled components into your project. They are Tailwind CSS v4 utilities over `--kind-*` theme tokens, with light and dark from `color-scheme`.
- **Built on UI SDK.** Focus, keyboard navigation, popups, dismissal and screen reader announcements come from [UI SDK](https://ui-sdk.dev/docs), not hand-written code.

## Quick start

Agent UI needs Tailwind CSS v4. Pick the layer your app uses:

| Layer | Needs | Registry item |
| --- | --- | --- |
| React | React 19 | `<name>` |
| Web Components | any page | `<name>-web` |
| Vue | Vue 3.5 or later | `<name>-vue` |
| Svelte | Svelte 5.33 or later, with runes | `<name>-svelte` |
| Solid | Solid 2 (`solid-js` and `@solidjs/web`) | `<name>-solid` |

Add the `@kind-ui` registry to your `components.json`. In a React app, run `npx shadcn@latest init` first if you have none; a Vue, Svelte or Solid app writes the file by hand, as [Get Started](https://kindui.dev/docs/agent-ui/#install-with-the-shadcn-cli) shows:

```json
{
  "registries": {
    "@kind-ui": "https://kindui.dev/r/{name}.json"
  }
}
```

Then add the chat, with your layer's suffix, and the AI SDK:

```bash
npx shadcn@latest add @kind-ui/ai-sdk-chat && npm install ai @ai-sdk/react          # React
npx shadcn@latest add @kind-ui/ai-sdk-chat-vue && npm install ai @ai-sdk/vue        # Vue
npx shadcn@latest add @kind-ui/ai-sdk-chat-svelte && npm install ai @ai-sdk/svelte  # Svelte
npx shadcn@latest add @kind-ui/ai-sdk-chat-solid                                    # Solid
npx shadcn@latest add @kind-ui/ai-sdk-chat-web                                      # Web Components
```

The AI SDK has no Solid or Web Components package, so those items install `ai` and make the chat with `createChat`.

Pass the same chat to `ChatConversation` and `ChatComposer`. The chat posts to `/api/chat`, which answers with a UI message stream, as [Build an AI Chat with the AI SDK](https://kindui.dev/docs/agent-ui/guides/ai-sdk-chat/) shows.

React:

```tsx
import { useChat } from "@ai-sdk/react";
import { ChatComposer, ChatConversation } from "@/components/ui/ai-sdk-chat";

export function Chat() {
  const chat = useChat();
  return (
    <>
      <ChatConversation chat={chat} aria-label="Chat" />
      <ChatComposer chat={chat} aria-label="Message" />
    </>
  );
}
```

Vue:

```vue
<script setup lang="ts">
import { useChat } from "@ai-sdk/vue";
import { ChatComposer, ChatConversation } from "@/components/ui/vue/ai-sdk-chat";

const chat = useChat();
</script>

<template>
  <ChatConversation :chat="chat" aria-label="Chat" />
  <ChatComposer :chat="chat" aria-label="Message" />
</template>
```

Svelte:

```svelte
<script lang="ts">
  import { Chat } from "@ai-sdk/svelte";
  import { ChatComposer, ChatConversation } from "@/components/ui/svelte/ai-sdk-chat/index.js";

  const chat = new Chat({});
</script>

<ChatConversation {chat} aria-label="Chat" />
<ChatComposer {chat} aria-label="Message" />
```

Solid:

```tsx
import { ChatComposer, ChatConversation, createChat } from "@/components/ui/solid/ai-sdk-chat";

export function Chat() {
  const chat = createChat();
  return (
    <>
      <ChatConversation chat={chat} aria-label="Chat" />
      <ChatComposer chat={chat} aria-label="Message" />
    </>
  );
}
```

Web Components bind the chat to a `kind-conversation` and a `kind-composer` already on the page (the guide shows their markup):

```ts
import { bindChat, createChat } from "@/components/ui/web/ai-sdk-chat";
import { defineComposer } from "@/components/ui/web/composer";
import { defineConversation } from "@/components/ui/web/conversation";

defineConversation();
defineComposer();

bindChat(createChat(), {
  conversation: document.querySelector("kind-conversation")!,
  composer: document.querySelector("kind-composer")!,
});
```

To show a coding agent's work, spread `harnessTools()` onto `ChatConversation`, as [Show a Coding Agent's Work](https://kindui.dev/docs/agent-ui/guides/coding-agents/) shows.

Add any other component by name, with your layer's suffix:

```bash
npx shadcn@latest add @kind-ui/composer          # React
npx shadcn@latest add @kind-ui/composer-web      # Web Components
npx shadcn@latest add @kind-ui/composer-vue      # Vue
npx shadcn@latest add @kind-ui/composer-svelte   # Svelte
npx shadcn@latest add @kind-ui/composer-solid    # Solid
```

The first `add` also installs `@kind-ui/agent-ui`, `@ui-sdk/core` and your layer's UI SDK package at their pinned versions, imports `@kind-ui/agent-ui/styles.css` into your stylesheet, and writes an `AGENTS.md` beside the components for coding agents. The React components build in a default Next.js 16 app, Turbopack included, with no extra config.

To set it up with a coding agent instead, copy the prompt from [Get Started](https://kindui.dev/docs/agent-ui/#quick-start).

Give your coding agent the Agent UI skill, so it knows which component fits a job and how to compose them, connect the AI SDK, expose actions to agents and ask the person first:

```bash
npx skills add kind-ui/agent-ui --skill agent-ui
```

It also ships in the npm package, at `node_modules/@kind-ui/agent-ui/skills/agent-ui/SKILL.md`.

## Usage

### React

```tsx
import { Composer, ComposerInput, ComposerSubmit } from "@/components/ui/composer";

export function Prompt() {
  return (
    <Composer aria-label="Message" onSubmit={(draft) => chat.send(draft.text, draft.attachments)}>
      <ComposerInput aria-label="Prompt" placeholder="Ask anything" />
      <ComposerSubmit />
    </Composer>
  );
}
```

Return a promise from `onSubmit` to keep the composer pending until the message is sent.

### Web Components

Each `-web` item exports a `define…` function that registers its `kind-*` elements. They render into light DOM, so the same stylesheet styles them:

```ts
import { defineStep } from "@/components/ui/web/step";

defineStep();
```

```html
<kind-step status="complete">
  <kind-step-trigger>
    <button><kind-step-icon></kind-step-icon><kind-step-title>Read the logs</kind-step-title></button>
  </kind-step-trigger>
  <kind-step-content><p>Three timeouts.</p></kind-step-content>
</kind-step>
```

Props are kebab-case attributes or properties, and callbacks are lowercase DOM events. Each component page lists both.

### Vue

```vue
<script setup>
import { Composer, ComposerInput, ComposerSubmit } from "@/components/ui/vue/composer";

const send = (draft) => chat.send(draft.text, draft.attachments);
</script>

<template>
  <Composer aria-label="Message" :on-submit="send">
    <ComposerInput aria-label="Prompt" placeholder="Ask anything" />
    <ComposerSubmit />
  </Composer>
</template>
```

### Svelte

```svelte
<script lang="ts">
  import { Composer, ComposerInput, ComposerSubmit } from "@/components/ui/svelte/composer/index.js";
</script>

<Composer aria-label="Message" onSubmit={(draft) => chat.send(draft.text, draft.attachments)}>
  <ComposerInput aria-label="Prompt" placeholder="Ask anything" />
  <ComposerSubmit />
</Composer>
```

### Solid

```tsx
import { Composer, ComposerInput, ComposerSubmit } from "@/components/ui/solid/composer";

export function Prompt() {
  return (
    <Composer aria-label="Message" onSubmit={(draft) => chat.send(draft.text, draft.attachments)}>
      <ComposerInput aria-label="Prompt" placeholder="Ask anything" />
      <ComposerSubmit />
    </Composer>
  );
}
```

Part and option names match React's in every layer. Controlled props and callbacks follow each framework (`v-model:open` in Vue, `bind:open` in Svelte, `open` and `onOpenChange` in Solid), and each component page's API reference lists them.

### Agents

Create one UI SDK agent bridge, and every Agent UI component on the page joins it:

```ts
import { createAgent } from "@ui-sdk/react/agent"; // or @ui-sdk/web/agent, @ui-sdk/vue/agent, …

const agent = createAgent();

agent.snapshot(); // [{ ref: "c1", component: "kind-model-selector", label: "Model", value: "gpt-6.1-sol", actions: ["setValue"] }, …]
await agent.act({ steps: [{ ref: "Model", action: "setValue", args: ["claude-sonnet-5.5"] }] });
```

An agent sends a whole task in one `act` call. Give a model the `snapshot`, `act` and `query` tools from `agentTools`, or a browser's agent through WebMCP with `registerTools(agent, { allow })`, and pass `act` a `signal` that the chat's Stop aborts. Each action reaches your callbacks with `details.source` set to `"agent"`. Actions that decide something, like approving a tool call or accepting a plan, wait for a person to confirm unless your `allow` lets them through. Each component page's **Agent** section lists its actions, and the [Agents](https://kindui.dev/docs/agent-ui/agents/) page wires it all up.

### AI SDK

```ts
import { fromUIMessages, toApprovalResponse } from "@kind-ui/agent-ui/adapters/ai-sdk";

const rendered = fromUIMessages(messages, { status, error });
```

`ai` is an optional peer dependency, imported for types only. See the [AI SDK adapter](https://kindui.dev/docs/agent-ui/adapters/ai-sdk/) page.

## Components

67 components in six groups, plus two experimental blocks (Data Table and Facts). Each name links to its docs page, with a live example and every layer's code.

### Chat

| Component | Description |
| --- | --- |
| [Conversation](https://kindui.dev/docs/agent-ui/components/conversation/) | A message log that follows new content and offers a jump to the latest, with loading, error and empty states. |
| [Message](https://kindui.dev/docs/agent-ui/components/message/) | A chat message with copy, regenerate, edit and branch controls, a menu of ways to regenerate, its author and time, and Retry or Continue when it failed or stopped. |
| [Markdown](https://kindui.dev/docs/agent-ui/components/markdown/) | Streaming markdown that parses only the blocks that changed. |
| [Code Block](https://kindui.dev/docs/agent-ui/components/code-block/) | A code block with its language, a wrap toggle and a copy button. |
| [Markdown Table](https://kindui.dev/docs/agent-ui/components/markdown-table/) | A table that scrolls sideways instead of squeezing its columns, with a copy button. |
| [Composer](https://kindui.dev/docs/agent-ui/components/composer/) | A prompt input with mentions, commands, attachments, submit and stop, steering a running turn, saved drafts, and a layout for narrow screens. |
| [Attachments](https://kindui.dev/docs/agent-ui/components/attachments/) | A removable list of attached files. |
| [Uploader](https://kindui.dev/docs/agent-ui/components/uploader/) | File uploads with progress, cancel and retry. |
| [Loader](https://kindui.dev/docs/agent-ui/components/loader/) | A labeled loading indicator. |
| [Thinking Indicator](https://kindui.dev/docs/agent-ui/components/thinking-indicator/) | Shows that the agent is thinking. |
| [Typing Indicator](https://kindui.dev/docs/agent-ui/components/typing-indicator/) | Shows that the agent is typing. |
| [Streaming Text](https://kindui.dev/docs/agent-ui/components/streaming-text/) | Appended text chunks fading in, with an optional caret. |
| [AI SDK Chat](https://kindui.dev/docs/agent-ui/guides/ai-sdk-chat/) | An AI SDK chat rendered as a Conversation and a Composer, wired to send, stop, retry, approve, queue and steer, with typed tool renderers. |

### Agent activity

| Component | Description |
| --- | --- |
| [Step](https://kindui.dev/docs/agent-ui/components/step/) | One step of an agent's work, with its status and details. Includes Step List. |
| [Status](https://kindui.dev/docs/agent-ui/components/status/) | Whether an agent is running, waiting, complete or has failed. |
| [Reasoning](https://kindui.dev/docs/agent-ui/components/reasoning/) | The model's reasoning as a step, with its thoughts streamed as markdown. |
| [Tool](https://kindui.dev/docs/agent-ui/components/tool/) | A tool call as a step, from its input to its output or error. |
| [Chain of Thought](https://kindui.dev/docs/agent-ui/components/chain-of-thought/) | A summary of the steps an agent took, with each step's details. |
| [Step Group](https://kindui.dev/docs/agent-ui/components/step-group/) | A turn's tool calls, commands or agents folded under one line that names the work and its status. |
| [Task](https://kindui.dev/docs/agent-ui/components/task/) | The steps an agent takes for one task, as it takes them. |
| [Plan](https://kindui.dev/docs/agent-ui/components/plan/) | The steps an agent plans to take, with a progress bar and an Accept button. |
| [Subagent](https://kindui.dev/docs/agent-ui/components/subagent/) | A subagent's run: its own steps, a Stop button and its result. |
| [Queue](https://kindui.dev/docs/agent-ui/components/queue/) | The agent's to-do list, queued and completed, that people can reorder and clear. |

### Human input

| Component | Description |
| --- | --- |
| [Confirmation](https://kindui.dev/docs/agent-ui/components/confirmation/) | Approve or deny what the agent wants to do, and keep the decision in view. |
| [Question](https://kindui.dev/docs/agent-ui/components/question/) | Single choice, multiple choice and free text questions in one form. |
| [Checkpoint](https://kindui.dev/docs/agent-ui/components/checkpoint/) | A point in the conversation a person can go back to, after a dialog asks first. |
| [Model Selector](https://kindui.dev/docs/agent-ui/components/model-selector/) | Pick the model that answers, from a button that opens a searchable list grouped by provider. |
| [Reasoning Effort](https://kindui.dev/docs/agent-ui/components/reasoning-effort/) | Choose how hard the model thinks, from a row of levels. |
| [Suggestion](https://kindui.dev/docs/agent-ui/components/suggestion/) | Prompts a person can send in one press. |
| [Context Meter](https://kindui.dev/docs/agent-ui/components/context-meter/) | How full the context window is, what fills it, and how much of the plan's usage limits is left. |
| [Feedback](https://kindui.dev/docs/agent-ui/components/feedback/) | Rate a response and optionally leave a comment. |
| [Notice](https://kindui.dev/docs/agent-ui/components/notice/) | A calm callout for info, success, a warning or an error. |
| [Guardrail Notice](https://kindui.dev/docs/agent-ui/components/guardrail-notice/) | Shows that a guardrail blocked or filtered content, with the policy reason. |

### Developer output

| Component | Description |
| --- | --- |
| [Sources](https://kindui.dev/docs/agent-ui/components/sources/) | The sources a response used, behind a compact count that opens into links. |
| [Inline Citation](https://kindui.dev/docs/agent-ui/components/inline-citation/) | A marker in running text whose card shows the sources it points to. |
| [Document](https://kindui.dev/docs/agent-ui/components/document/) | A document card with its title, kind and size, and an expandable preview. |
| [Generated Image](https://kindui.dev/docs/agent-ui/components/generated-image/) | An image the agent is making, from progress to preview to the full image. |
| [Preview Frame](https://kindui.dev/docs/agent-ui/components/preview-frame/) | A page an agent built, or HTML it wrote, running in a sandboxed frame with phone and tablet widths. |
| [Tool Frame](https://kindui.dev/docs/agent-ui/components/tool-frame/) | An MCP Apps view for a tool call, sandboxed, that asks a person before it calls a tool or sends a message. |
| [Diff](https://kindui.dev/docs/agent-ui/components/diff/) | The files an agent changed, with Keep and Undo by file, by change or all at once. |
| [Change Review](https://kindui.dev/docs/agent-ui/components/change-review/) | A run's changed files beside the selected file's Diff, with Keep all, Undo all and keys to move file to file. |
| [File Tree](https://kindui.dev/docs/agent-ui/components/file-tree/) | Changed files as a folder tree, with each change and its added and removed lines. |
| [Terminal](https://kindui.dev/docs/agent-ui/components/terminal/) | A command and its output in ANSI colors, following the end as it streams. |
| [Stack Trace](https://kindui.dev/docs/agent-ui/components/stack-trace/) | An error the agent hit, with its frames and the library frames folded away. |
| [Test Results](https://kindui.dev/docs/agent-ui/components/test-results/) | A test run's results over a filterable tree of suites. |
| [Transcript](https://kindui.dev/docs/agent-ui/components/transcript/) | Speaker-labelled, timed segments with search and playback seeking. |
| [Selection](https://kindui.dev/docs/agent-ui/components/selection/) | A small toolbar of actions above text a person selects in a reply. |
| [Action](https://kindui.dev/docs/agent-ui/components/action/) | An action run on selected text, shown as a step. |
| [Read Aloud](https://kindui.dev/docs/agent-ui/components/read-aloud/) | A Read aloud button that speaks text through the browser or a server voice, with Pause and a speed. |
| [Data Table](https://kindui.dev/docs/agent-ui/experimental/data-table/) | Experimental. Rows an agent returned, or items it compared, under headings that sort, with numbers, dates and links typed. |
| [Facts](https://kindui.dev/docs/agent-ui/experimental/facts/) | Experimental. Labels beside their values as a description list, in one or two columns, each with an optional hint. |

### Composer controls

| Component | Description |
| --- | --- |
| [Picker](https://kindui.dev/docs/agent-ui/components/picker/) | A button that opens a searchable list of choices, with groups, two-line rows, pages and footer actions. |
| [Add Menu](https://kindui.dev/docs/agent-ui/components/add-menu/) | A plus button that opens a menu of what can be added, with icons, descriptions, groups and submenus. |
| [Settings Menu](https://kindui.dev/docs/agent-ui/components/settings-menu/) | A menu of settings: toggles drawn as switches, and choices in submenus showing their value. |
| [Connectors](https://kindui.dev/docs/agent-ui/components/connectors/) | A button showing how many tools are on, opening a menu of MCP servers with their status, Sign in, and a switch per tool. |
| [Approval Mode](https://kindui.dev/docs/agent-ui/components/approval-mode/) | How much the agent may do without asking, chosen from a menu with the risky mode marked. |
| [Model Control](https://kindui.dev/docs/agent-ui/components/model-control/) | The model, its effort and context window in one button, with a submenu each and model marks by default. |
| [Context Bar](https://kindui.dev/docs/agent-ui/components/context-bar/) | Removable context chips, the ones that don't fit behind a +N button that lists them. |
| [Dictation](https://kindui.dev/docs/agent-ui/components/dictation/) | A mic button that turns speech into text through a source the host chooses, with a live waveform. |

### Thread & shell

| Component | Description |
| --- | --- |
| [Thread List](https://kindui.dev/docs/agent-ui/components/thread-list/) | Past chats grouped by date, to open, rename, pin, share or delete. |
| [Thread Search](https://kindui.dev/docs/agent-ui/components/thread-search/) | A search dialog over past chats, grouped like the list, with New chat. |
| [Sidebar](https://kindui.dev/docs/agent-ui/components/sidebar/) | A panel beside the page that people resize and collapse, and a drawer on narrow screens. |
| [Day Separator](https://kindui.dev/docs/agent-ui/components/day-separator/) | A heading where a new day starts in a conversation, reading Today or Yesterday. |
| [Connection Status](https://kindui.dev/docs/agent-ui/components/connection-status/) | A pill over the conversation while the connection drops, comes back or resumes a stream. |
| [Share Dialog](https://kindui.dev/docs/agent-ui/components/share-dialog/) | Choose who can open a chat, then create, copy or stop sharing its link. |
| [Toast](https://kindui.dev/docs/agent-ui/components/toaster/) | Brief messages in a corner that stack, swipe away and take an action like Undo. |
| [Conversation Search](https://kindui.dev/docs/agent-ui/components/conversation-search/) | Find text in a conversation's messages, with marks beside the scrollbar. |
| [Kbd](https://kindui.dev/docs/agent-ui/components/kbd/) | A key or a shortcut, like mod+k, shown as ⌘K on a Mac and Ctrl+K elsewhere. |
| [Shortcuts Sheet](https://kindui.dev/docs/agent-ui/components/shortcuts-sheet/) | A Keyboard shortcuts button whose dialog lists every shortcut the page registered with a description, grouped. |

## Showcases

Each showcase plays one scripted agent run with several components working together:

- [Agent Activity](https://kindui.dev/docs/agent-ui/showcase/agent-activity/): reasoning, parallel tool calls with an approval, a plan, a subagent and a queue.
- [Human Input](https://kindui.dev/docs/agent-ui/showcase/human-input/): a question, an approval inside a tool call, a checkpoint, notices, feedback and suggestions, with a model selector, reasoning effort and context meter in the composer.
- [Developer Output](https://kindui.dev/docs/agent-ui/showcase/developer-output/): a transcript, terminal output, test results and a stack trace, a file tree, a document, a generated image, cited sources and an action on selected text.

## Packages

The npm package holds the behavior, types and styles the copied components import:

```bash
npm install @kind-ui/agent-ui @ui-sdk/core
```

| Entry | Contents |
| --- | --- |
| `@kind-ui/agent-ui` | Neutral types for messages, parts, steps, tool calls and approvals |
| `@kind-ui/agent-ui/core` | The primitives, the markdown engine and the motion helper |
| `@kind-ui/agent-ui/adapters/ai-sdk` | AI SDK message mapping |
| `@kind-ui/agent-ui/styles.css` | Component styles and theme tokens |

Releases are published from CI with [npm provenance](https://docs.npmjs.com/generating-provenance-statements). The [package README](packages/agent-ui/README.md) covers the theme tokens and the adapter in detail.

## Theming

Set any `--kind-*` token in your own `@theme` or `:root`. Colors are `light-dark()` pairs, so dark mode follows `color-scheme`:

```css
@import "tailwindcss";
@import "@kind-ui/agent-ui/styles.css";

:root {
  color-scheme: light dark;
  --kind-color-accent: var(--color-violet-600);
  --kind-radius: 0.5rem;
}
```

## Repository

| Path | Contents |
| --- | --- |
| [`packages/agent-ui`](packages/agent-ui) | The `@kind-ui/agent-ui` package, its render files and the published `agent-ui` skill |
| [`registry`](registry) | The shadcn registry catalog served at `kindui.dev/r` |
| [`apps/docs`](apps/docs) | The docs site, with every component's page and live example |
| [`tests`](tests) | Browser specs for every layer, fixtures and consumer type tests |
| [`scripts`](scripts) | Checks: UI SDK usage guard, packed package, bundle size, registry consumers |

## Contributing

Requires Node 22.22 (or 24.11) or newer and npm 11.9.

```bash
npm ci
npm run check:fast   # lint, typecheck, script and unit tests
npm run dev:docs     # docs site with every example
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) before you open a pull request. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

To install an unpublished build in a local integration app, run `npm run pack:local` and install the printed
tarball path with `npm install <tarball-path>`. The tarball goes into `artifacts/local-pack/` and has a
`-local.<hash>` prerelease version derived from its packed contents, so dependency caches can distinguish
different builds. This does not change the source version or the release workflow.

## License

[MIT](LICENSE). Third-party notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
