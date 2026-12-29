import type { StepStatus } from "./step.js";

export interface Source {
  id: string;
  title: string;
  url?: string;
  snippet?: string;
  mediaType?: string;
  /** An icon for the source, like its site's favicon. */
  favicon?: string;
}

/** Who wrote a message. */
export interface MessageAuthor {
  id: string;
  name: string;
  /** An image of the author. Without one, the avatar shows the name's initials. */
  avatarUrl?: string;
  /** People's avatars are circles, agents' rounded squares. */
  kind?: "agent" | "person";
}

/** A retry in progress. The status under it stays `"submitted"` or `"streaming"`. */
export interface RetryState {
  /** Counts from 1 for the first retry. */
  attempt: number;
  maxAttempts?: number;
  /** Seconds until the next attempt, as the server reported it, counted from when the host passes it. */
  retryAfter?: number;
  /** What went wrong, in words, like "Rate limited". Leads the line. */
  reason?: string;
}

/** One of the steps a Step Group holds, which core can't read from the host's rows. */
export interface StepGroupItem {
  id: string;
  status: StepStatus;
  /** Which entry of the group's `kinds` words the step, like `"read"` or `"agent"`. */
  kind?: string;
  /** What the step acts on, like a file or a command. Shown as code in the group's title. */
  target?: string;
}

/** A decision on an edit that's already applied: kept, or undone. */
export type DiffDecision = "kept" | "undone";

/** A parsed unified-diff hunk. Lines retain their leading space, `+`, `-` or `\` marker. */
export interface DiffHunkInput {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: readonly string[];
}

/** One file a run changed, for Diff. Give `patch`, `hunks`, or `before` and `after`. */
export interface DiffFile {
  path: string;
  /**
   * Your own stable name for the file, like a database id, handed back in Keep, Undo and comment targets. The path
   * stays the key, so paths must still be unique; `reveal` and `startComment` take either.
   */
  id?: string;
  /** The path before a rename. */
  oldPath?: string;
  /** Defaults to what the patch's headers say, else `"modified"`. */
  status?: "added" | "modified" | "deleted" | "renamed";
  /** Handed to `highlight`. */
  language?: string;
  /** A unified diff of this file, as `git diff` writes it. While `streaming`, only its complete changes show. */
  patch?: string;
  /** Already-parsed hunks in file order. Pass a new array when they change. */
  hunks?: readonly DiffHunkInput[];
  /** Set to `false` until the host supplies the file's changes. */
  loaded?: boolean;
  /** The addition count to show while `loaded` is `false`. */
  additions?: number;
  /** The deletion count to show while `loaded` is `false`. */
  deletions?: number;
  /**
   * The file's text before the change. With a `patch` or `hunks`, the full text of either side fills in the
   * unchanged lines between and after the changes, so they fold into runs a person can show.
   */
  before?: string;
  /** The file's text after the change. With a `patch` or `hunks`, it's preferred over `before` for the folded lines. */
  after?: string;
  /**
   * Whether the lines' numbers are real. `false` for changes cut from a snippet, like an agent's edit of a few lines,
   * whose numbers would count from the snippet's start. Defaults to `true`.
   */
  lineNumbers?: boolean;
  /** Whether the patch is still arriving. No file can be kept or undone until every file's patch has arrived. */
  streaming?: boolean;
  /** What the person decided for the whole file. */
  decision?: DiffDecision;
  /** What the person decided for each change (hunk), by its index in the file. */
  changes?: ({ decision?: DiffDecision } | undefined)[];
}

/** A review comment in a `DiffThread`. */
export interface DiffComment {
  id: string;
  /** Markdown source. */
  body: string;
  author?: MessageAuthor;
  canEdit?: boolean;
  canDelete?: boolean;
}

/** A file-level thread or a thread on one side of a diff. */
export type DiffThread = {
  id: string;
  path: string;
  comments: DiffComment[];
  resolved?: boolean;
} & DiffCommentAnchor;

/** A review thread shown on its own, outside a diff: what Review Thread shows. */
export interface ReviewThread {
  id: string;
  /** What it's about, like "src/cache.ts, line 12". */
  title?: string;
  comments: DiffComment[];
  resolved?: boolean;
}

/** Omit the coordinates for a comment on the file itself. */
export type DiffCommentAnchor =
  | { side?: never; line?: never; startLine?: never }
  | {
      /** `"old"` for removed lines, `"new"` for added or unchanged lines. */
      side: "old" | "new";
      /** The line, or the last line of a range. */
      line: number;
      /** The first line of a range, on the same side. */
      startLine?: number;
    };

/** A conversation in a list of them. */
export interface Thread {
  id: string;
  title: string;
  /** ISO 8601. Picks the thread's date group. */
  updatedAt?: string;
  pinned?: boolean;
  /** A group of the host's, like a project or a folder, in place of the date group. Empty means none. */
  group?: string;
  /** The thread's own URL, so its row is a real link. */
  href?: string;
  /**
   * Where the thread's run is: `"queued"` before it starts, `"running"`, waiting on the person for an approval
   * (`"awaiting-approval"`) or an answer (`"awaiting-input"`), `"error"` once it failed, or `"complete"`.
   */
  status?: "queued" | "running" | "awaiting-approval" | "awaiting-input" | "error" | "complete";
  /** ISO 8601: when it started waiting on the person. Orders "Needs you", oldest first. */
  waitingSince?: string;
  /** The row's second line: "+120 −8 in 4 files", the latest step while running, or what it waits on. */
  summary?: string;
  /** Longer text for Thread List's `hoverPreview` card, like the opening of the last reply. */
  preview?: string;
  /** Whether it's archived: listed only in Thread List's `view: "archived"`. */
  archived?: boolean;
  unread?: boolean;
  /** The text that matched a search. */
  snippet?: string;
  /**
   * An icon before the title, like the model's logo: an image URL, or a name that a `ThreadListRowIcon` you render
   * turns into one. Decorative: the title names the row.
   */
  icon?: string;
  /** Short labels shown as chips after the title, like a branch or a model. They join the row's name. */
  meta?: readonly string[];
}

export interface TaskItem {
  id: string;
  title: string;
  status: "pending" | "running" | "complete" | "error";
  files?: string[];
}

export interface PlanItem {
  id: string;
  title: string;
  description?: string;
  status: "pending" | "running" | "complete" | "skipped";
}

export interface QueueItem {
  id: string;
  title: string;
  description?: string;
  status: "pending" | "complete";
  /** Disable Send now for this item without blocking the rest of the queue. */
  sendDisabled?: boolean;
}

export interface TestCase {
  id: string;
  name: string;
  status: "pass" | "fail" | "skip";
  durationMs?: number;
  error?: { message: string; stack?: string };
}

export interface TestSuite {
  id: string;
  name: string;
  tests: TestCase[];
}

export interface QuestionOption {
  value: string;
  label: string;
  description?: string;
  /** What choosing it would look like, like a snippet of the file it writes, shown under the options once chosen. */
  preview?: string;
  /** Prevents choosing this option. */
  disabled?: boolean;
  /** Explains why this option can't be chosen and disables it even if `disabled` is false. */
  disabledReason?: string;
}

export interface Question {
  id: string;
  prompt: string;
  /**
   * `"number"` is answered as its digits (`"42"`), `"boolean"` as `"true"` or `"false"`, and `"secret"` is a masked
   * field whose answer only `onSubmit` gets.
   */
  kind: "single" | "multiple" | "text" | "number" | "boolean" | "secret";
  options?: QuestionOption[];
  required?: boolean;
  placeholder?: string;
  /** A line under the prompt. */
  description?: string;
  /** A text answer's format, checked before it's sent: a date is `YYYY-MM-DD`, a date and time `YYYY-MM-DDTHH:mm`. */
  format?: "email" | "uri" | "date" | "date-time";
  /** The least a number may be, the fewest options to choose, or the fewest characters of text or a secret. */
  min?: number;
  /** The most a number may be, the most options to choose, or the most characters of text or a secret. */
  max?: number;
  /** Whether a number must be whole. */
  integer?: boolean;
}

/** Answers by question id: an option's value, several values, or text. */
export type Answers = Record<string, string | string[]>;

/** A model to choose from. `Icon` is what each render layer takes as an icon: an image URL unless it says otherwise. */
export interface ModelOption<Icon = string> {
  id: string;
  name: string;
  group?: string;
  description?: string;
  /**
   * Shown before the name, in the list and in the field. Decorative: the name stays the model's label. Model Control
   * shows its family's mark when there's none.
   */
  icon?: Icon;
  /** The harness that runs this model, shown as a badge beside its icon in Model Control. */
  harness?: string;
  disabled?: boolean;
  /**
   * The `value`s of the effort levels the model supports, for Model Control. Leave it out for every level; `[]` for
   * a model without effort levels.
   */
  efforts?: string[];
  /** A short relative cost the host writes, like "1×", "3×", "Free" or "$0.40", shown at the end of the model's row. */
  cost?: string;
  /**
   * The `value`s of the context windows the model supports, for Model Control. Leave it out for every one; `[]` for a
   * model without a choice of context window.
   */
  contextWindows?: string[];
  /** Lists it in Model Control's "More models" submenu, after the others. */
  more?: boolean;
}

export interface SuggestionItem {
  id: string;
  label: string;
  description?: string;
}

/** Token counts for one context window, as the model reports them. */
export interface TokenUsage {
  input?: number;
  output?: number;
  reasoning?: number;
  cached?: number;
}

/** What part of a context window holds, like messages or files, in tokens. Slices don't overlap. */
export interface UsageSlice {
  id: string;
  label: string;
  value: number;
}

/** A usage limit over a window of time, like a 5-hour or a weekly limit. */
export interface UsageLimit {
  id: string;
  /** Names it, like "5-hour limit" or "Weekly limit". */
  label: string;
  used: number;
  total: number;
  /** What `used` and `total` count. Defaults to `"requests"`. */
  unit?: "tokens" | "requests" | "credits" | "currency";
  /** The ISO 4217 code of a `"currency"` limit. Defaults to `"USD"`. */
  currency?: string;
  /** ISO 8601: when the window resets. */
  resetsAt?: string;
  /** ISO 8601: when the window started. With `resetsAt`, gives the pace. */
  windowStartedAt?: string;
}

/** A file or folder in a file tree. */
export interface FileTreeEntry {
  /** Relative and `/`-separated, like `src/index.ts`. A path ending in `/` is an empty folder. */
  path: string;
  /** How the change being shown touched the file, shown as a badge. */
  change?: "added" | "modified" | "deleted" | "renamed";
  /** Lines the change added, a whole number from 0, shown as `+N`. 0 shows nothing. */
  additions?: number;
  /** Lines the change removed, a whole number from 0, shown as `−N`. 0 shows nothing. */
  deletions?: number;
}

/** One line of a stack trace. `raw` is the line as written; the rest is what could be read from it. */
export interface StackFrame {
  raw: string;
  fn?: string;
  file?: string;
  /** Counted from 1. */
  line?: number;
  /** Counted from 1. */
  column?: number;
  /** Whether the frame is in a library rather than the app. */
  library?: boolean;
}

/** A word of a transcript segment, timed in seconds. */
export interface TranscriptWord {
  text: string;
  start: number;
  end: number;
}

/** A speaker's turn in a transcript, timed in seconds. */
export interface TranscriptSegment {
  id: string;
  speaker: string;
  start: number;
  end: number;
  text: string;
  words?: TranscriptWord[];
}

/** An action the selection toolbar offers for the selected text. */
export interface SelectionActionItem {
  id: string;
  label: string;
  description?: string;
}

/** A row of a picker. `Icon` is what each render layer takes as an icon. A row with `items` opens a page of them. */
export interface PickerItem<Icon = unknown> {
  value: string;
  label: string;
  /** A second line under the label. */
  description?: string;
  /** Trailing text, like a branch's ahead and behind counts. */
  meta?: string;
  /** What screen readers hear in place of `meta`, after the label, like ", 3 times the cost". */
  metaLabel?: string;
  icon?: Icon;
  /** More words the search matches. */
  keywords?: string[];
  group?: string;
  disabled?: boolean;
  items?: PickerItem<Icon>[];
  /**
   * A keyboard shortcut shown at the row's end, in UI SDK's shortcut syntax, like `"mod+shift+p"`. It's only shown:
   * the host registers the key.
   */
  shortcut?: string;
  /** Whether a toggle the row runs is on, shown with a check whatever is chosen. Leave it out for other rows. */
  checked?: boolean;
  /** Whether choosing it closes the list, over the picker's own `closeOnSelect`. */
  closeOnSelect?: boolean;
}

/** A footer row of a picker, like "More models". */
export interface PickerAction<Icon = unknown> {
  id: string;
  label: string;
  description?: string;
  icon?: Icon;
  /** A keyboard shortcut shown at the row's end, in UI SDK's shortcut syntax. The host registers the key. */
  shortcut?: string;
  /** Whether running it closes the list, over the picker's own `closeOnSelect`. */
  closeOnSelect?: boolean;
  /** Keeps it from running: the arrow keys skip it, and `run` refuses it. */
  disabled?: boolean;
}

/** A tool an MCP server offers, on or off for the agent. */
export interface ConnectorTool {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
}

/** An MCP server and the state of its connection: its tools are listed only while it's `"connected"`. */
export interface Connector<Icon = string> {
  id: string;
  name: string;
  status: "connected" | "connecting" | "needs-auth" | "error";
  /** Shown before the name. Decorative: the name stays the connector's label. */
  icon?: Icon;
  /** What went wrong, shown under the name while the status is `"error"`. */
  error?: string;
  tools?: ConnectorTool[];
}

/** An entry of a menu. One with `items` opens a submenu of them. */
export interface MenuEntry<Icon = unknown> {
  id: string;
  label: string;
  description?: string;
  icon?: Icon;
  group?: string;
  disabled?: boolean;
  items?: MenuEntry<Icon>[];
}

/** A setting that is on or off, drawn as a switch. */
export interface SettingsToggle<Icon = unknown> {
  type: "toggle";
  id: string;
  label: string;
  description?: string;
  icon?: Icon;
  /** Nonempty text that locks this setting and explains why. */
  lockedReason?: string;
}

/** A value a choice setting can take. Options with a `group` are listed under its label, in first-seen order. */
export interface SettingsOption<Icon = unknown> {
  value: string;
  label: string;
  icon?: Icon;
  /** A short text badge beside the option's icon. */
  badge?: string;
  group?: string;
  /** Shown dimmed: it can be focused but not chosen. Defaults to `false`. */
  disabled?: boolean;
  /** Shown under the label when disabled, if supplied. */
  disabledReason?: string;
  /** Trailing text, like a model's cost. */
  meta?: string;
  /** What screen readers hear in place of `meta`, after the label, like ", 3 times the cost". */
  metaLabel?: string;
}

/** A setting with one value of several, chosen in a submenu of its own. */
export interface SettingsChoice<Icon = unknown> {
  type: "choice";
  id: string;
  label: string;
  icon?: Icon;
  options: SettingsOption<Icon>[];
  /** Nonempty text that locks this setting and explains why. */
  lockedReason?: string;
}

/** A row of a settings menu. */
export type SettingsEntry<Icon = unknown> = SettingsToggle<Icon> | SettingsChoice<Icon>;

/** A settings menu's values by setting `id`: `true` or `false` for a toggle, an option's `value` for a choice. */
export type SettingsValues = Record<string, boolean | string>;

/** A mode of an approval mode menu. A `danger` mode lets the agent do more without asking. */
export interface ApprovalModeOption {
  value: string;
  label: string;
  description?: string;
  danger?: boolean;
  /** Keeps the mode visible but prevents choosing it. */
  disabled?: boolean;
  /** Explains why the mode is unavailable in place of its description, and disables it. */
  disabledReason?: string;
}

/** A level of an effort slider, in order from least to most effort. */
export interface EffortLevel {
  value: string;
  label: string;
  disabled?: boolean;
  disabledReason?: string;
}

/** A context window a model can run with, like "200K" or "1M", in order from smallest to largest. */
export interface ContextWindowOption {
  value: string;
  label: string;
  disabled?: boolean;
  disabledReason?: string;
}

/** A file, selection or other context attached to the next message. */
export interface ContextChip<Icon = unknown> {
  id: string;
  label: string;
  /** What the context is, like `"file"`, written as `data-kind`. */
  kind?: string;
  icon?: Icon;
}

/** A way to regenerate a message, like "More concise". One with `items` opens a submenu of them. */
export interface RegenerateOption<Icon = unknown> {
  id: string;
  label: string;
  description?: string;
  icon?: Icon;
  items?: RegenerateOption<Icon>[];
}
