// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { UIMessage } from "ai";
import type { Answers, DiffFile, PlanItem, Question } from "../../types/index.js";
import {
  type DynamicToolRenderers,
  diffTool,
  planTool,
  questionTool,
  rowTool,
  subagentTool,
  type ToolRenderer,
  type ToolRenderers,
  terminalTool,
} from "./renderers.js";

// Every harness's input schema differs and built-in outputs are `unknown`, so each reader takes what it finds.
type Loose = Record<string, unknown>;
const record = (value: unknown): Loose =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Loose) : {};
const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);
const first = (input: unknown, ...keys: string[]) => {
  const values = record(input);
  for (const key of keys) {
    const found = text(values[key]);
    if (found !== undefined) return found;
  }
  return undefined;
};
const code = (value: string) => `\`${value.replaceAll("`", "'")}\``;
// "Reading `a.ts`" while it runs, "Read `a.ts`" once it's done.
const verb = (status: string, running: string, done: string) =>
  status === "running" || status === "pending" || status === "awaiting-input" ? running : done;

const pathOf = (input: unknown) => first(input, "file_path", "path", "target_file", "notebook_path");

/** A shell command's output from any harness: a string, `{ output }`, `{ stdout, stderr }` or MCP content. */
function commandOutput(output: unknown): string | undefined {
  if (typeof output === "string") return output;
  const values = record(output);
  const own = text(values.output) ?? text(values.aggregated_output);
  if (own !== undefined) return own;
  const streams = [text(values.stdout), text(values.stderr)].filter((part) => part !== undefined);
  if (streams.length > 0) return streams.join("\n");
  if (Array.isArray(values.content)) {
    return values.content.flatMap((part) => text(record(part).text) ?? []).join("\n") || undefined;
  }
  return undefined;
}

function exitCode(output: unknown): number | undefined {
  const values = record(output);
  const code = values.exitCode ?? values.exit_code ?? values.code;
  return typeof code === "number" ? code : undefined;
}

/** What a todo's status says, in Plan's words. Claude Code's are fixed; OpenCode's and Cursor's are free strings. */
function itemStatus(status: unknown): PlanItem["status"] {
  const value = typeof status === "string" ? status.toLowerCase() : "";
  if (/\b(not|un|in)[\s_-]?(complete|done|finish)/.test(value)) return "pending";
  if (/progress|running|active|doing/.test(value)) return "running";
  if (/complete|done|finish/.test(value)) return "complete";
  if (/cancel|skip|delet|abandon/.test(value)) return "skipped";
  return "pending";
}

/** A todo list's steps: Claude Code's `todos` with `activeForm`, OpenCode's, Cursor's, Grok Build's and Deep Agents'. */
function todoItems(input: unknown): PlanItem[] | undefined {
  const todos = record(input).todos;
  if (!Array.isArray(todos)) return undefined;
  return todos.flatMap((todo, index) => {
    const values = record(todo);
    if (typeof todo === "string") return [{ id: String(index), title: todo, status: "pending" as const }];
    const status = itemStatus(values.status);
    const title =
      (status === "running" ? text(values.activeForm) : undefined) ??
      first(values, "content", "title", "description", "task");
    if (title === undefined) return [];
    return [{ id: text(values.id) ?? String(index), title, status }];
  });
}

// Harness questions take options and free text together; Question's take one kind, so free text is its own.
const otherId = (id: string) => `${id}:other`;

interface HarnessQuestion {
  id: string;
  question: string;
  options: { id: string; label: string; description?: string }[];
  allowMultiple: boolean;
  allowFreeForm: boolean;
  /** Free text that mustn't show, like a token. Question has no masked field, so such a call stays a Tool. */
  secret: boolean;
}

function harnessQuestions(input: unknown): HarnessQuestion[] | undefined {
  const questions = record(input).questions;
  if (!Array.isArray(questions)) return undefined;
  return questions.flatMap((entry) => {
    const values = record(entry);
    const id = text(values.id);
    const question = text(values.question) ?? text(values.header);
    if (id === undefined || question === undefined) return [];
    const options = (Array.isArray(values.options) ? values.options : []).flatMap((option) => {
      const { id, label, description } = record(option);
      if (typeof id !== "string" || typeof label !== "string") return [];
      return [typeof description === "string" ? { id, label, description } : { id, label }];
    });
    return [
      {
        id,
        question,
        options,
        allowMultiple: values.allowMultiple === true,
        // `allowFreeForm` is `true` or `{ secret }`.
        allowFreeForm:
          options.length === 0 || values.allowFreeForm === true || typeof values.allowFreeForm === "object",
        secret: (values.allowFreeForm as { secret?: unknown } | undefined)?.secret === true,
      },
    ];
  });
}

function toQuestions(input: unknown): Question[] | undefined {
  const partial = record(input).allowPartialAnswers === true;
  const questions = harnessQuestions(input);
  if (questions?.some((entry) => entry.secret)) return undefined;
  return questions?.flatMap((entry): Question[] => {
    if (entry.options.length === 0) {
      return [{ id: entry.id, prompt: entry.question, kind: "text", required: !partial }];
    }
    // A choice with free text beside it is answered by either, so neither alone is required.
    const required = !partial && !entry.allowFreeForm;
    const options = entry.options.map(({ id, label, description }) =>
      description ? { value: id, label, description } : { value: id, label },
    );
    const choice: Question = {
      id: entry.id,
      prompt: entry.question,
      kind: entry.allowMultiple ? "multiple" : "single",
      options,
      required,
    };
    if (!entry.allowFreeForm) return [choice];
    return [choice, { id: otherId(entry.id), prompt: "Something else", kind: "text" }];
  });
}

type HarnessAnswers = Record<string, { optionIds: string[]; freeform?: string }>;

function toHarnessAnswers(answers: Answers, input: unknown) {
  const result: HarnessAnswers = {};
  const questions = harnessQuestions(input) ?? [];
  for (const entry of questions) {
    const value = answers[entry.id];
    const freeform = entry.options.length === 0 ? value : answers[otherId(entry.id)];
    const optionIds = entry.options.length === 0 ? [] : Array.isArray(value) ? value : value ? [value] : [];
    const words = typeof freeform === "string" && freeform.trim() !== "" ? freeform : undefined;
    if (optionIds.length === 0 && words === undefined) continue;
    result[entry.id] = words === undefined ? { optionIds } : { optionIds, freeform: words };
  }
  const action = Object.keys(result).length === questions.length ? "answered" : "partially-answered";
  return { action, answers: result } as const;
}

function fromHarnessAnswers(output: unknown, input: unknown): Answers | undefined {
  const { action, answers } = record(output);
  if (action === "declined" || action === "cancelled") return {};
  if (action !== "answered" && action !== "partially-answered") return undefined;
  const result: Answers = {};
  for (const entry of harnessQuestions(input) ?? []) {
    const { optionIds, freeform } = record(record(answers)[entry.id]);
    const ids = Array.isArray(optionIds) ? optionIds.filter((id) => typeof id === "string") : [];
    if (entry.options.length === 0) {
      if (typeof freeform === "string") result[entry.id] = freeform;
      continue;
    }
    if (ids.length > 0) result[entry.id] = entry.allowMultiple ? ids : (ids[0] as string);
    if (typeof freeform === "string" && freeform !== "") result[otherId(entry.id)] = freeform;
  }
  return result;
}

/** A subagent's answer: a string, `{ result }`, `{ text }` or MCP content. */
function subagentResult(output: unknown): string | undefined {
  if (typeof output === "string") return output;
  const values = record(output);
  const own = text(values.result) ?? text(values.text) ?? text(values.output);
  if (own !== undefined) return own;
  const content = Array.isArray(output) ? output : values.content;
  if (Array.isArray(content)) {
    return content.flatMap((part) => text(record(part).text) ?? []).join("\n\n") || undefined;
  }
  return undefined;
}

/**
 * Codex's `apply_patch` text, `*** Begin Patch` … `*** End Patch`, as Diff's files. Its hunks carry no line numbers,
 * so an updated file's changes show against the lines around them, without numbers.
 */
export function codexPatchFiles(patch: string): DiffFile[] {
  const files: (DiffFile & { lines: string[] })[] = [];
  let file: (DiffFile & { lines: string[] }) | undefined;
  for (const line of patch.split("\n")) {
    const header = /^\*\*\* (Add|Update|Delete) File: (.+)$/.exec(line);
    if (header) {
      const kind = header[1] as "Add" | "Update" | "Delete";
      file = {
        path: (header[2] as string).trim(),
        status: kind === "Add" ? "added" : kind === "Delete" ? "deleted" : "modified",
        lines: [],
      };
      files.push(file);
      continue;
    }
    const move = /^\*\*\* Move to: (.+)$/.exec(line);
    if (move && file) {
      file.oldPath = file.path;
      file.path = (move[1] as string).trim();
      file.status = "renamed";
      continue;
    }
    if (line === "*** End Patch") file = undefined;
    if (!file || line.startsWith("***")) continue;
    if (line.startsWith("@@")) continue;
    file.lines.push(line);
  }
  return files.map(({ lines, ...entry }) => {
    const side = (keep: string) =>
      lines
        .flatMap((line) => (line === "" || line[0] === " " || line[0] === keep ? [line.slice(1)] : []))
        .join("\n");
    if (entry.status === "deleted") return entry;
    if (entry.status === "added") return { ...entry, before: "", after: side("+") };
    return { ...entry, before: side("-"), after: side("+"), lineNumbers: false };
  });
}

const patchText = (input: unknown) =>
  typeof input === "string" ? input : first(input, "patch", "input", "content");

function editFiles(input: unknown): DiffFile[] | undefined {
  const path = pathOf(input);
  if (path === undefined) return undefined;
  const values = record(input);
  const before = values.old_string ?? values.old_str;
  const after = values.new_string ?? values.new_str;
  if (typeof before !== "string" && typeof after !== "string") return undefined;
  return [
    {
      path,
      before: typeof before === "string" ? before : "",
      after: typeof after === "string" ? after : "",
      lineNumbers: false,
    },
  ];
}

function writeFiles(input: unknown): DiffFile[] | undefined {
  const path = pathOf(input);
  const content = first(input, "content", "file_text") ?? record(input).content;
  if (path === undefined || typeof content !== "string") return undefined;
  return [{ path, before: "", after: content }];
}

const filesHeading = (
  files: DiffFile[] | undefined,
  input: unknown,
  [running, done]: [string, string],
  status: string,
) => {
  const action = verb(status, running, done);
  const only = files?.length === 1 ? (files[0] as DiffFile).path : files?.length ? undefined : pathOf(input);
  if (only) return `${action} ${code(only)}`;
  return files?.length ? `${action} ${files.length} files` : "";
};

type Preset = ToolRenderer<UIMessage, string, never>;
type Words = NonNullable<Preset["summary"]>;

// How each kind of built-in reads in a turn's summary line. Tools that share words share one object, which Step
// Group counts together: "Read 6 files, edited 2 files and ran `npm test`".
const words = (live: string, done: string, one: string, many: string, target?: Words["target"]): Words =>
  target ? { live, done, one, many, target } : { live, done, one, many };
const commands = words("Running", "Ran", "command", "commands", (input) => first(input, "command", "cmd"));
const edits = words("Editing", "Edited", "file", "files", pathOf);
const writes = words("Writing", "Wrote", "file", "files", pathOf);
const reads = words("Reading", "Read", "file", "files", pathOf);
const lists = words("Listing", "Listed", "folder", "folders", (input) =>
  first(input, "path", "target_directory"),
);
const searches = words("Searching for", "Searched for", "pattern", "patterns", (input) =>
  first(input, "pattern", "query"),
);
const webSearches = words("Searching the web for", "Searched the web for", "query", "queries", (input) =>
  first(input, "query", "searchTerm"),
);
const fetches = words("Fetching", "Fetched", "page", "pages", (input) => first(input, "url"));
const agents = words("Running", "Ran", "agent", "agents");
const changes = words("Changing", "Changed", "file", "files", (input) => text(record(input).path));

const bash: Preset = terminalTool({
  command: (input) => first(input, "command", "cmd"),
  output: commandOutput,
  exitCode,
  summary: commands,
});

const edit: Preset = diffTool({
  files: editFiles,
  heading: ({ input, status }) => filesHeading(editFiles(input), input, ["Editing", "Edited"], status),
  summary: edits,
});

const write: Preset = diffTool({
  files: writeFiles,
  heading: ({ input, status }) => filesHeading(writeFiles(input), input, ["Writing", "Wrote"], status),
  summary: writes,
});

const applyPatch: Preset = diffTool({
  files: (input) => {
    const patch = patchText(input);
    return patch === undefined ? undefined : codexPatchFiles(patch);
  },
  heading: ({ input, status }) => {
    const patch = patchText(input);
    return filesHeading(patch ? codexPatchFiles(patch) : undefined, input, ["Editing", "Edited"], status);
  },
  summary: edits,
});

// An earlier version of the list reads as where the plan stood then.
const todos: Preset = planTool({
  items: todoItems,
  heading: ({ input }) => {
    const items = todoItems(input) ?? [];
    const done = items.filter((item) => item.status === "complete" || item.status === "skipped").length;
    return `Plan, ${done} of ${items.length} done`;
  },
});

const subagent: Preset = subagentTool({
  label: (input) => first(input, "description", "prompt", "name"),
  agentName: (input) => first(input, "subagent_type", "subagentType", "agent", "agent_type", "name"),
  result: subagentResult,
  summary: agents,
});

const ask: Preset = questionTool({
  questions: toQuestions,
  answer: (answers, input) => toHarnessAnswers(answers, input),
  skip: () => ({ action: "declined" }),
  answers: fromHarnessAnswers,
});

const titled = (summary: Words, heading: NonNullable<Preset["heading"]>): Preset => ({ heading, summary });

const read = titled(reads, ({ input, status }) => {
  const path = pathOf(input);
  return path ? `${verb(status, "Reading", "Read")} ${code(path)}` : "";
});

const list = titled(lists, ({ input, status }) => {
  const path = first(input, "path", "target_directory");
  return `${verb(status, "Listing", "Listed")} ${path ? code(path) : "files"}`;
});

const search = titled(searches, ({ input, status }) => {
  const pattern = first(input, "pattern", "query");
  return pattern ? `${verb(status, "Searching for", "Searched for")} ${code(pattern)}` : "";
});

const glob = titled(searches, ({ input, status }) => {
  const pattern = first(input, "pattern");
  return pattern ? `${verb(status, "Finding", "Found")} ${code(pattern)}` : "";
});

const webSearch = titled(webSearches, ({ input, status }) => {
  const query = first(input, "query", "searchTerm");
  return query ? `${verb(status, "Searching the web for", "Searched the web for")} ${code(query)}` : "";
});

const fetchUrl = titled(fetches, ({ input, status }) => {
  const url = first(input, "url");
  return url ? `${verb(status, "Fetching", "Fetched")} ${code(url)}` : "";
});

const changeVerbs = { create: "Created", modify: "Edited", delete: "Deleted" } as const;

const fileChange: Preset = rowTool({
  heading: ({ input }) => {
    const { event, path } = record(input);
    const done = changeVerbs[event as keyof typeof changeVerbs] ?? "Changed";
    return typeof path === "string" ? `${done} ${code(path)}` : "";
  },
  summary: changes,
});

const tokens = new Intl.NumberFormat("en");

const compaction: Preset = rowTool({
  heading: "Compacted the conversation",
  detail: (output) => {
    const { summary, tokensBefore, tokensAfter } = record(output);
    const counts =
      typeof tokensBefore === "number" && typeof tokensAfter === "number"
        ? `From ${tokens.format(tokensBefore)} to ${tokens.format(tokensAfter)} tokens.`
        : undefined;
    return [counts, text(summary)].filter(Boolean).join("\n\n") || undefined;
  },
});

/** The renderers `harnessTools` returns: spread them onto a conversation. */
export interface HarnessRenderers<Node = unknown> {
  /** Built-in tools by their common and native names. */
  tools: ToolRenderers<UIMessage, Node>;
  /** `fileChange` and `compaction`, which `HarnessAgent` sends as dynamic tools. */
  dynamic: DynamicToolRenderers<Node>;
}

/**
 * Renderers for the built-in tools of the AI SDK's coding-agent harnesses, so a `HarnessAgent` chat shows Terminals,
 * Diffs, Plans, Subagents and Questions instead of raw tool calls: `bash` is a Terminal; `edit`, `write`, `create`
 * and Codex's `apply_patch` are Diffs; todo lists are Plans; subagent tools are Subagents; `askUserQuestions` is a
 * Question answered through `addToolOutput`; reads and searches are titled Tools; and `fileChange` and `compaction`
 * are one line each. Spread it onto a conversation, `{...harnessTools()}`, and add your own after it. No preset
 * offers Always allow: a harness's built-ins follow its `permissionMode`, not your `toolApproval`.
 */
export function harnessTools<Node = unknown>(): HarnessRenderers<Node> {
  const tools: Record<string, Preset> = {
    bash,
    PowerShell: bash,
    edit,
    write,
    create: write,
    apply_patch: applyPatch,
    TodoWrite: todos,
    todowrite: todos,
    todo_write: todos,
    write_todos: todos,
    updateTodos: todos,
    Agent: subagent,
    agent: subagent,
    task: subagent,
    spawn_subagent: subagent,
    askUserQuestions: ask,
    read,
    view: read,
    read_file: read,
    ls: list,
    list_dir: list,
    grep: search,
    semanticSearch: search,
    glob,
    webSearch,
    WebFetch: fetchUrl,
    webfetch: fetchUrl,
    web_fetch: fetchUrl,
    fetch: fetchUrl,
    webFetch: fetchUrl,
  };
  return {
    tools: tools as unknown as ToolRenderers<UIMessage, Node>,
    dynamic: { fileChange, compaction } as unknown as DynamicToolRenderers<Node>,
  };
}

const PRESETS: ReadonlySet<unknown> = new Set<unknown>([
  bash,
  edit,
  write,
  applyPatch,
  todos,
  subagent,
  ask,
  read,
  list,
  search,
  glob,
  webSearch,
  fetchUrl,
  fileChange,
  compaction,
]);

/**
 * Whether any of these renderer sets holds a `harnessTools()` preset, so the chat runs a coding agent. Such an agent
 * keeps its own history, which switching branches can't rewind, so `ChatConversation` keeps no branches for it unless
 * asked.
 */
export function fromHarness(...sets: (object | undefined)[]): boolean {
  return sets.some(
    (set) => set !== undefined && Object.values(set).some((renderer) => PRESETS.has(renderer)),
  );
}
