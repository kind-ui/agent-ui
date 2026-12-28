/** A tool call. `Input` and `Output` type the values when the host knows its tools; both default to `unknown`. */
export interface ToolCall<Input = unknown, Output = unknown> {
  toolCallId: string;
  name: string;
  /** The call in words, like "Read `sign-in.ts`", shown in place of its name. */
  title?: string;
  dynamic: boolean;
  /** The tool's name in the agent that ran it, when it differs from `name`, like Claude Code's `Bash` for `bash`. */
  nativeName?: string;
  input: { state: "streaming" | "ready"; value: Input };
  /** Present once there is output; `0`, `false`, `""` and `null` are valid values. */
  output?: { state: "available" | "preliminary"; value: Output };
  outcome?: "error" | "denied" | "cancelled";
  approval?: Approval;
}

export interface Approval {
  approvalId: string;
  /** Increments when the host replaces a request. */
  generation: number;
  /** `expired`: the deadline passed before a decision. `cancelled`: the request was withdrawn before one. */
  state: "requested" | "submitting" | "submit-failed" | "responded" | "auto" | "expired" | "cancelled";
  /**
   * The recorded decision. `always` says it was Always allow, and `scope` where it reaches, like "in this project",
   * in the words the outcome shows. `optionId` names the decision option chosen, when the request offered its own.
   * `by` says who decided, like "Alex" or "Policy", and `at` when, as an ISO 8601 date-time.
   */
  decision?: {
    approved: boolean;
    reason?: string;
    always?: boolean;
    scope?: string;
    optionId?: string;
    by?: string;
    at?: string;
  };
  /** ISO 8601: when the request expires. Shows "Decide in 4 min"; past it, "Expired" until the host resolves it. */
  expiresAt?: string;
  /** Why the request asks a person, like "Writes outside the project", from the policy that asked. */
  requestReason?: string;
}
