---
"@kind-ui/agent-ui": minor
---

Drive tool approvals from AI SDK 7's `toolApproval` policies, with Always allow and request deadlines:

- `createApprovalRules()` keeps a person's Always allow rules (in memory, or in a `storage` like `sessionStorage`), scoped to one chat or the session, with an optional `ruleLifetime`. Pass it to `ChatConversation` (or `createChatView`) as `approvals`, set `always: true` on the tools a person may always allow, and send `approvals.rules()` in your transport's `body`.
- `toolApprovalWithRules(rules, policy, { alwaysAllowable, chatId })` wraps your route's `toolApproval`. It approves a call only when the policy would ask a person, the tool is in `alwaysAllowable` and a rule holds, so a forged rule can't approve more than a person could, and it never overrides `denied`.
- An always-allowed call reads "Always allowed `search_docs` in this chat". With `expiresAt`, Confirmation counts down, and past the deadline the chat denies the request once with the reason "Expired" (or only shows it expired, with `onExpire: "keep"`), reading "Expired before a decision" rather than "Denied".
- Confirmation shows the approval's `requestReason`, a policy's `user-approval` reason, where `riskText` sits, unless you set `riskText`.
