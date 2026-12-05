// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { ToolApprovalStatus } from "ai";
import type { Message, ToolCall } from "../../types/index.js";

/** Where an Always allow reaches: one chat, or as long as the rules' storage keeps them. */
export type ApprovalScope = "chat" | "session";

/** A person's Always allow: calls to `tool` are approved without asking. */
export interface ApprovalRule {
  tool: string;
  scope: ApprovalScope;
  /** The chat a `chat` rule holds in. */
  chatId?: string;
  /** ISO 8601: when the rule stops holding. */
  expiresAt?: string;
}

/** Words for each scope, used in Always allow's name and outcome and in the server's reason. */
export type ApprovalScopeWords = Partial<Record<ApprovalScope, string>>;

const SCOPE_WORDS: Record<ApprovalScope, string> = { chat: "in this chat", session: "in this session" };

/** Options for `createApprovalRules`. */
export interface ApprovalRulesOptions {
  /** Keeps the rules, like `sessionStorage`. Without it they last as long as the page. */
  storage?: { getItem(key: string): string | null; setItem(key: string, value: string): void };
  /** @default "kind-approval-rules" */
  storageKey?: string;
  /**
   * Where a new Always allow reaches.
   * @default "chat"
   */
  scope?: ApprovalScope;
  /** The scopes in words. @default { chat: "in this chat", session: "in this session" } */
  scopes?: ApprovalScopeWords;
  /** How long a new rule holds, in milliseconds. Without it a rule holds until it's revoked. */
  ruleLifetime?: number;
  /** When a request stops being answerable, as ISO 8601, or `undefined` for never. */
  expiresAt?: (call: ToolCall, message: Message) => string | undefined;
  /**
   * What happens to a request past `expiresAt`: `"deny"` sends `{ approved: false, reason: "Expired" }` once, so the
   * run doesn't wait forever; `"keep"` shows it expired and sends nothing.
   * @default "deny"
   */
  onExpire?: "deny" | "keep";
  /** The clock, in milliseconds. @default Date.now */
  now?: () => number;
}

/** What `createApprovalRules` returns: the person's Always allow rules, for the chat view and the request body. */
export interface ApprovalRules {
  /** Where a new Always allow reaches. */
  readonly scope: ApprovalScope;
  /** Whether a request past its deadline is denied. */
  readonly onExpire: "deny" | "keep";
  /** The clock the rules read. */
  now(): number;
  /** The scope in words, like "in this chat". */
  scopeText(scope?: ApprovalScope): string;
  /** When a call's request stops being answerable, from `expiresAt`. */
  expiresAt(call: ToolCall, message: Message): string | undefined;
  /** The rules that still hold, expired ones dropped. Send them in the request body for `toolApprovalWithRules`. */
  rules(): ApprovalRule[];
  /** Records an Always allow for `tool` in `chatId`, and that `approvalId` was approved under it. */
  allow(tool: string, chatId: string, approvalId: string): ApprovalRule;
  /** The scope `approvalId` was always-allowed in, while its rule holds. */
  allowedIn(approvalId: string): ApprovalScope | undefined;
  /** Removes the rules for `tool`, in one scope or every one. */
  revoke(tool: string, scope?: ApprovalScope): void;
  /** Counts changes, so a view knows to map its messages again. */
  readonly revision: number;
}

type Saved = { rules: ApprovalRule[]; allowed: Record<string, Omit<ApprovalRule, "expiresAt">> };

const same = (a: Omit<ApprovalRule, "expiresAt">, b: Omit<ApprovalRule, "expiresAt">) =>
  a.tool === b.tool && a.scope === b.scope && (a.scope === "session" || a.chatId === b.chatId);

const live = (rule: ApprovalRule, now: number) =>
  rule.expiresAt === undefined || Date.parse(rule.expiresAt) > now;

/**
 * The person's Always allow rules. Pass them to `createChatView` as `approvals`, and send `rules()` in the request
 * body, where `toolApprovalWithRules` reads them. A rule narrows nothing on the client: only the server approves.
 */
export function createApprovalRules(options: ApprovalRulesOptions = {}): ApprovalRules {
  const { storage, storageKey = "kind-approval-rules", scope = "chat", ruleLifetime } = options;
  const words = { ...SCOPE_WORDS, ...options.scopes };
  const now = options.now ?? Date.now;
  let memory: Saved = { rules: [], allowed: {} };
  let revision = 0;

  const read = (): Saved => {
    if (!storage) return memory;
    try {
      const saved = JSON.parse(storage.getItem(storageKey) ?? "null") as Partial<Saved> | null;
      return { rules: saved?.rules ?? [], allowed: saved?.allowed ?? {} };
    } catch {
      return { rules: [], allowed: {} };
    }
  };
  const write = (saved: Saved) => {
    revision++;
    memory = saved;
    storage?.setItem(storageKey, JSON.stringify(saved));
  };
  const current = () => {
    const saved = read();
    const at = now();
    const rules = saved.rules.filter((rule) => live(rule, at));
    if (rules.length !== saved.rules.length) write({ ...saved, rules });
    return { ...saved, rules };
  };

  return {
    scope,
    onExpire: options.onExpire ?? "deny",
    now,
    get revision() {
      return revision;
    },
    scopeText: (of = scope) => words[of],
    expiresAt: (call, message) => options.expiresAt?.(call, message),
    rules: () => current().rules,
    allow(tool, chatId, approvalId) {
      const saved = current();
      const rule: ApprovalRule = { tool, scope, ...(scope === "chat" && { chatId }) };
      if (ruleLifetime !== undefined) rule.expiresAt = new Date(now() + ruleLifetime).toISOString();
      write({
        rules: [...saved.rules.filter((each) => !same(each, rule)), rule],
        allowed: { ...saved.allowed, [approvalId]: { tool, scope, ...(scope === "chat" && { chatId }) } },
      });
      return rule;
    },
    allowedIn(approvalId) {
      const { rules, allowed } = current();
      const entry = allowed[approvalId];
      return entry && rules.some((rule) => same(rule, entry)) ? entry.scope : undefined;
    },
    revoke(tool, of) {
      const saved = current();
      const keep = (rule: Omit<ApprovalRule, "expiresAt">) => rule.tool !== tool || (of && rule.scope !== of);
      write({
        rules: saved.rules.filter(keep),
        allowed: Object.fromEntries(Object.entries(saved.allowed).filter(([, rule]) => keep(rule))),
      });
    },
  };
}

/** The tool names a policy covers: a per-tool policy's keys, or any name for a policy function. */
export type PolicyTools<Policy> = Policy extends (...args: never[]) => unknown
  ? string
  : keyof Policy & string;

/** Options for `toolApprovalWithRules`. */
export interface ToolApprovalWithRulesOptions<Policy> {
  /** The tools a person may always allow. A rule for any other tool is ignored. */
  alwaysAllowable: readonly PolicyTools<Policy>[];
  /** The chat the request is for, from the request body: a `chat` rule holds only there. */
  chatId: string;
  /** The scopes in words, for the approval's reason. */
  scopes?: ApprovalScopeWords;
  /** The clock, in milliseconds. @default Date.now */
  now?: () => number;
}

const statusType = (status: ToolApprovalStatus) =>
  (typeof status === "object" && status !== null ? status.type : status) ?? "not-applicable";

/** Reads rules from a request body, which nothing vouches for: anything that isn't a rule is dropped. */
const parse = (rules: unknown): ApprovalRule[] =>
  Array.isArray(rules)
    ? rules.filter(
        (rule): rule is ApprovalRule =>
          typeof rule === "object" &&
          rule !== null &&
          typeof rule.tool === "string" &&
          (rule.scope === "chat" || rule.scope === "session") &&
          (rule.chatId === undefined || typeof rule.chatId === "string") &&
          (rule.expiresAt === undefined || typeof rule.expiresAt === "string"),
      )
    : [];

/**
 * Wraps the server's `toolApproval` policy, a per-tool record or a function as AI SDK 7 takes it, with the person's Always allow rules from the request body. A call the
 * policy sends to `user-approval` is approved, with the reason "Always allowed in this chat", only when its tool is in
 * `alwaysAllowable` and a rule for it holds in this chat. Nothing else changes: a rule never turns `denied` into
 * `approved`, and a rule for a tool the server didn't offer is ignored.
 */
export function toolApprovalWithRules<Policy extends object>(
  rules: unknown,
  policy: Policy,
  options: ToolApprovalWithRulesOptions<Policy>,
): Policy {
  const words = { ...SCOPE_WORDS, ...options.scopes };
  const at = (options.now ?? Date.now)();
  const allowable = new Set<string>(options.alwaysAllowable);
  const holding = new Map<string, ApprovalScope>();
  for (const rule of parse(rules)) {
    if (!allowable.has(rule.tool) || !live(rule, at)) continue;
    if (rule.scope === "chat" && rule.chatId !== options.chatId) continue;
    if (!holding.has(rule.tool) || rule.scope === "chat") holding.set(rule.tool, rule.scope);
  }
  const decide = (tool: string, status: ToolApprovalStatus): ToolApprovalStatus => {
    const scope = holding.get(tool);
    if (scope === undefined || statusType(status) !== "user-approval") return status;
    return { type: "approved", reason: `Always allowed ${words[scope]}` };
  };
  const settle = (tool: string, status: ToolApprovalStatus | PromiseLike<ToolApprovalStatus>) =>
    typeof (status as PromiseLike<unknown> | undefined)?.then === "function"
      ? Promise.resolve(status).then((resolved) => decide(tool, resolved))
      : decide(tool, status as ToolApprovalStatus);

  type Decide = (...args: unknown[]) => ToolApprovalStatus | PromiseLike<ToolApprovalStatus>;
  if (typeof policy === "function") {
    return ((call: { toolCall: { toolName: string } }) =>
      settle(call.toolCall.toolName, (policy as Decide)(call))) as Policy;
  }
  const entries = policy as Record<string, unknown>;
  const wrapped: Record<string, unknown> = { ...entries };
  for (const tool of allowable) {
    const entry = entries[tool];
    wrapped[tool] =
      typeof entry === "function"
        ? (...args: unknown[]) => settle(tool, (entry as Decide)(...args))
        : decide(tool, entry as ToolApprovalStatus);
  }
  return wrapped as Policy;
}
