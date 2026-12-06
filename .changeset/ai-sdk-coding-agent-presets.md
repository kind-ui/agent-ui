---
"@kind-ui/agent-ui": minor
---

Show coding agents that run through the AI SDK's `HarnessAgent` with real components: spread `harnessTools()` onto `ChatConversation` (Web Components: into `bindChat`'s options).

- `bash` shows as a Terminal; `edit`, `write`, `create` and Codex's `apply_patch` as a Diff inside Tool, updating while the edit streams; todo lists (`TodoWrite`, `todowrite` and the others) as one Plan, each earlier version the agent rewrote folded to a line like "Plan, 1 of 3 done"; subagent tools (`Agent`, `agent`, `task`) as a Subagent, with a preliminary `UIMessage` output's steps inside it; `askUserQuestions` as a Question that answers through `addToolOutput`; reads and searches as Tools titled in words; and `fileChange` and `compaction` as one line each.
- Every harness names its inputs its own way, so the presets read what they find, and an input they can't read shows as a plain Tool. A call waiting for approval stays a Tool, which asks for it. No preset offers Always allow.
- New presets for your own tools: `planTool`, `subagentTool`, `questionTool` and `rowTool`. `diffTool` takes `files` for a change to several files.
- `ChatConversation` and `bindChat` take `dynamic`, renderers for dynamic tools by name. A call finds its renderer by its name, then by the agent's `nativeToolName`.
- A tool's `heading` also gets its `output`, and a tool with a preliminary output reads as running, not complete.
- A message's text is a paragraph apart from the tool steps and other parts beside it, so an answer no longer runs into the steps above it.
- Fixed: a Web Components Question whose answers were recorded redrew its summary without end once the host set another property.
