import assert from "node:assert/strict";
import { test } from "node:test";
import * as core from "@kind-ui/agent-ui/core";
import * as genui from "@kind-ui/agent-ui/experimental/genui";
import * as dataTable from "@kind-ui/agent-ui/experimental/genui/data-table";
import * as facts from "@kind-ui/agent-ui/experimental/genui/facts";
import * as genuiKind from "@kind-ui/agent-ui/experimental/genui/kind";
import * as genuiSurface from "@kind-ui/agent-ui/experimental/genui/surface";
import { checkServer } from "@ui-sdk/core/testing";

// UI SDK's `checkServer` over every component primitive: creating it and rendering each part reads no browser
// global, clock, randomness or option, so server markup and hydration agree. `checkPattern` and `checkDirection`
// need a DOM, so they run in `tests/browser/wave-5/aria-patterns.spec.ts`.

const noop = () => {};
const step = { status: "running", label: "Search the docs" };
const source = { id: "s1", title: "Docs", url: "https://example.com/docs", snippet: "A page" };
const call = {
  toolCallId: "t1",
  name: "search",
  dynamic: false,
  input: { state: "ready", value: { q: "x" } },
  approval: { approvalId: "a1", generation: 0, state: "requested" },
};
const models = [
  { id: "m1", name: "Model One", group: "A", efforts: ["low", "high"] },
  { id: "m2", name: "Model Two", group: "B" },
];
const levels = [
  { value: "low", label: "Low" },
  { value: "high", label: "High" },
];
const settings = [
  { type: "toggle", id: "web", label: "Web search" },
  { type: "choice", id: "tone", label: "Tone", options: levels },
];
const words = [
  { text: "Hello", start: 0, end: 0.5 },
  { text: "there", start: 0.5, end: 1 },
];

// `keys` lists the parts of each slot that several parts share, by the prop that keys them.
const cases = {
  action: { options: { ...step, quote: "Some text", result: "Done" } },
  addMenu: { options: { label: "Add", items: [{ id: "file", label: "File" }], onAction: noop } },
  approvalMode: {
    options: {
      label: "Approvals",
      modes: [
        { value: "ask", label: "Ask" },
        { value: "auto", label: "Auto", danger: true },
      ],
      value: "ask",
      learnMoreHref: "https://example.com",
    },
  },
  attachments: {
    options: { items: [{ id: "a", name: "notes.txt", size: 12 }], onRemove: noop },
    keys: { item: ["a"] },
  },
  chainOfThought: {
    options: { ...step, steps: [{ id: "a", title: "Read", status: "complete" }], defaultOpenSteps: ["a"] },
    keys: { item: ["a"] },
  },
  changeReview: {
    options: {
      files: [
        { path: "src/a.ts", patch: "@@ -1,2 +1,2 @@\n a\n-b\n+B\n" },
        { path: "b.ts", before: "x\n", after: "y\n" },
      ],
      onKeep: noop,
      onUndo: noop,
    },
    keys: { file: ["src/a.ts"] },
    // jsdiff reads `Date.now` for its optional timeout, which the counts never set, as Diff's case says.
    known: ["creating it reads the clock or randomness (`Date.now`)"],
  },
  checkpoint: {
    options: {
      label: "Checkpoint",
      onRestore: noop,
      scopes: ["both", "code"],
      onCompare: noop,
      defaultOpen: true,
    },
  },
  codeBlock: {
    options: { code: "let a = 1", language: "js", diagram: () => Promise.resolve("<svg></svg>") },
  },
  composer: { options: { value: { text: "Hi", tokens: [], attachments: [] }, onSubmit: noop } },
  confirmation: {
    options: {
      approval: call.approval,
      label: "Run search?",
      decisionOptions: [{ id: "run", label: "Run once" }],
      onDecision: noop,
    },
    keys: { option: ["run"] },
  },
  contextBar: {
    options: {
      label: "Context",
      chips: [
        { id: "a", label: "notes.txt" },
        { id: "b", label: "plan.md" },
      ],
      onRemove: noop,
    },
    keys: { chip: ["a", "b"], item: ["b"] },
  },
  contextMeter: {
    options: { used: 57600, total: 128000, usage: { input: 50000, output: 7600 }, locale: "en" },
  },
  conversation: {
    options: { messageCount: 2, marks: [1], turnMarks: [0], newSince: 1, onLoadEarlier: noop },
    keys: { row: ["0", "1"], mark: ["1"], "turn-mark": ["0"], "new-since": ["1"] },
  },
  followJump: { options: {} },
  followMinimap: { options: {} },
  previewFrame: {
    options: { src: "https://preview.example.dev/" },
    keys: { viewport: ["desktop", "tablet", "mobile"] },
  },
  toolFrame: {
    options: {
      label: "Weather",
      resource: { uri: "ui://weather/forecast", mimeType: "text/html;profile=mcp-app", text: "<p>21°C</p>" },
    },
  },
  diff: {
    options: {
      files: [
        { path: "a.ts", patch: "@@ -1,2 +1,2 @@\n a\n-b\n+B\n@@ -20,2 +20,2 @@\n y\n-z\n+Z\n" },
        { path: "b.ts", before: "x\n", after: "y\n", decision: "kept" },
      ],
      defaultOpen: ["a.ts"],
      onKeep: noop,
      onUndo: noop,
    },
    keys: {
      file: ["a.ts", "b.ts"],
      line: ["a.ts#0.0", "a.ts#0.1", "a.ts#0.2", "a.ts#1.0"],
      pair: ["a.ts#0.0"],
      change: ["a.ts#h0", "a.ts#h1"],
      column: ["old", "new", "sign", "code"],
      // Comments load after the first render, so the server markup has none of these.
      thread: ["a.ts#t:t1"],
      comment: ["a.ts#t:t1/c1"],
      composer: ["a.ts#composer"],
    },
    // jsdiff reads `Date.now` for its optional timeout, which Diff never sets, so its output doesn't depend on it.
    known: ["creating it reads the clock or randomness (`Date.now`)"],
  },
  dictationButton: { options: { source: async function* () {}, bars: 2 }, keys: { bar: ["0", "1"] } },
  document: {
    options: {
      label: "notes.md",
      content: "# Notes",
      format: "markdown",
      downloads: [{ id: "md", label: "Markdown" }],
      onDownload: noop,
    },
    keys: { download: ["md"] },
  },
  feedback: { options: { rating: "up", onRate: noop, onComment: noop } },
  fileTree: {
    options: {
      entries: [{ path: "src/a.ts", change: "modified", additions: 2, deletions: 1 }],
      expanded: ["src"],
    },
    keys: { item: ["src", "src/a.ts"] },
  },
  generatedImage: {
    options: { alt: "A lighthouse", src: "/a.png", status: "complete", width: 4, height: 3 },
  },
  guardrailNotice: {
    options: { variant: "warning", label: "Blocked", reason: "Policy", detail: "Why", blocking: true },
  },
  inlineCitation: { options: { sources: [source] }, keys: { item: ["s1"] } },
  loader: { options: { label: "Loading" } },
  markdownDetails: { options: { defaultOpen: true } },
  markdownMath: { options: { tex: "x^2", display: true } },
  markdownTable: { options: {} },
  markdownView: { options: { source: "# Title\n\nSome **text**.\n\n| a | b |\n| - | - |\n| 1 | 2 |\n" } },
  message: {
    options: {
      messageRole: "assistant",
      status: "complete",
      text: "Hi",
      branchIndex: 0,
      branchCount: 2,
      onRegenerate: noop,
    },
  },
  modelControl: { options: { label: "Model", models, model: "m1", levels, settings } },
  modelSelector: {
    options: { models, value: "m1", onValueChange: noop, providerRail: true, defaultFavorites: ["m1"] },
    keys: { item: ["i:m1"], pin: ["i:m1"] },
  },
  notice: { options: { variant: "info", label: "Heads up", onDismiss: noop } },
  reviewThread: {
    options: {
      thread: {
        id: "t",
        title: "Plan",
        comments: [{ id: "c1", body: "Why?", canEdit: true, canDelete: true }],
      },
      onReply: noop,
      onResolve: noop,
      onEditComment: noop,
      onDeleteComment: noop,
    },
    keys: { comment: ["c1"], "comment-edit": ["c1"], "comment-delete": ["c1"] },
  },
  picker: {
    options: { items: [{ value: "a", label: "A" }], actions: [{ id: "more", label: "More" }], value: "a" },
    keys: { item: ["i:a"] },
  },
  plan: {
    options: { ...step, items: [{ id: "a", title: "Draft", status: "running" }], onAccept: noop },
    keys: { item: ["a"] },
  },
  question: {
    options: {
      questions: [
        { id: "a", prompt: "Pick one", kind: "single", options: levels },
        { id: "b", prompt: "Why?", kind: "text" },
      ],
      onSubmit: noop,
      onSkip: noop,
    },
    keys: { item: ["a", "b"] },
  },
  queue: {
    options: {
      items: [
        { id: "a", title: "Next", status: "pending" },
        { id: "b", title: "Done", status: "complete" },
      ],
      onRemove: noop,
      onReorder: noop,
    },
    keys: { section: ["pending", "complete"], item: ["a", "b"] },
  },
  reasoningEffort: { options: { levels, value: "low" } },
  reasoning: { options: { ...step, text: "Thinking **hard**" } },
  selection: { options: { label: "Text", actions: [{ id: "ask", label: "Ask" }] }, keys: { item: ["ask"] } },
  settingsMenu: { options: { label: "Settings", settings, values: { web: true, tone: "low" } } },
  kbd: { options: { keys: "mod+k" } },
  shortcutsSheet: { options: { shortcut: "shift+?", defaultOpen: true } },
  readAloud: { options: { text: "Hello there.", speech: { speak: async () => {} } } },
  connectors: {
    options: {
      connectors: [
        {
          id: "github",
          name: "GitHub",
          status: "connected",
          tools: [{ id: "search", name: "Search", enabled: true }],
        },
        { id: "drive", name: "Drive", status: "needs-auth" },
      ],
      onToolsChange() {},
      onSignIn() {},
    },
  },
  sources: { options: { sources: [source], defaultOpen: true }, keys: { item: ["s1"] } },
  stackTrace: {
    options: {
      stack: "TypeError: x is undefined\n    at run (src/a.ts:1:2)\n    at node_modules/lib/b.js:3:4",
      onOpenFrame: noop,
    },
    keys: { frame: ["0", "1"], group: ["1"] },
  },
  status: { options: { status: "running", label: "Working" } },
  stepList: { options: {}, keys: { item: ["a"] } },
  step: { options: step },
  stepGroup: {
    options: {
      items: [
        { id: "a", status: "complete", kind: "read", target: "a.ts" },
        { id: "b", status: "running", kind: "run", target: "npm test" },
        { id: "c", status: "pending", kind: "run", target: "npm run lint" },
      ],
      kinds: {
        read: { live: "Reading", done: "Read", one: "file", many: "files" },
        run: { live: "Running", done: "Ran", one: "command", many: "commands" },
      },
    },
    keys: { row: ["a"] },
  },
  stepGroupHeader: { options: { count: 3, meta: "Ready for review" } },
  streamingText: { options: { text: "Hello", caret: true }, keys: { chunk: ["0"] } },
  subagent: { options: { ...step, agentName: "Researcher", result: "Found it", onCancel: noop } },
  subagentPanel: {
    options: { items: [{ id: "reviewer", title: "Reviewer", status: "running" }] },
    keys: { row: ["reviewer"] },
  },
  subagentPreview: { options: { item: { id: "reviewer", title: "Reviewer", status: "running" } } },
  suggestion: {
    options: { suggestions: [{ id: "a", label: "Summarize" }], onPick: noop },
    keys: { item: ["a"] },
  },
  task: {
    options: { ...step, items: [{ id: "a", title: "Edit", status: "running", files: ["a.ts"] }] },
    keys: { item: ["a"] },
  },
  terminal: {
    options: { ...step, command: "npm test", output: "\u001b[32mok\u001b[0m\nnext" },
    keys: { line: ["0", "1"] },
  },
  testResults: {
    options: {
      suites: [
        {
          id: "s",
          name: "auth",
          tests: [
            { id: "t", name: "rejects", status: "fail", durationMs: 18, error: { message: "expected 401" } },
          ],
        },
      ],
    },
    keys: { item: ["s", "s/t"], failure: ["s/t"], count: ["pass", "fail", "skip"] },
  },
  thinkingIndicator: { options: { label: "Thinking" } },
  tool: { options: { call, onApprove: noop, onDeny: noop } },
  transcript: {
    options: {
      segments: [{ id: "a", speaker: "Ana", start: 0, end: 1, text: "Hello there", words }],
      onSeek: noop,
    },
    keys: { segment: ["a"], word: ["a/0", "a/1"] },
  },
  typingIndicator: { options: { label: "Typing" } },
  uploader: {
    options: {
      items: [{ id: "a", name: "a.png", size: 10, progress: 40, status: "uploading" }],
      onFiles: noop,
      onCancel: noop,
    },
    keys: { item: ["a"] },
  },

  // Wave 6 markers (AGENTS.md "Wave 6 shared-file markers"): each task adds its case right below its own line.

  // wave-6-task-2: Thread List

  threadList: {
    options: {
      threads: [
        {
          id: "a",
          title: "A",
          href: "#a",
          pinned: true,
          status: "running",
          summary: "Reading `a.ts`",
          icon: "/a.svg",
          meta: ["main"],
        },
        { id: "b", title: "B", status: "complete", updatedAt: "2026-11-18T08:00:00Z" },
        { id: "c", title: "C", status: "complete", updatedAt: "2026-11-17T08:00:00Z" },
      ],
      now: "2026-11-18",
      groupBy: "status",
      onSelect: noop,
      onRename: noop,
      onDelete: noop,
      hoverPreview: true,
      collapsibleGroups: true,
    },
    keys: {
      heading: ["heading:pinned", "heading:done"],
      "heading-cell": ["heading:pinned", "heading:done"],
      "group-toggle": ["heading:pinned", "heading:done"],
      "row-icon": ["a"],
      meta: ["a"],
      ...Object.fromEntries(
        ["row", "link-cell", "link", "status", "summary", "time", "editor", "more-cell", "more"].map(
          (slot) => [slot, ["a"]],
        ),
      ),
      // Present only without a status mark, and in `view: "archived"`.
      unread: ["b"],
      unarchive: ["b"],
      preview: ["a"],
      ...Object.fromEntries(["fold-row", "fold-cell", "fold"].map((slot) => [slot, ["fold:done"]])),
    },
  },

  // wave-6-task-3: Thread Search

  threadSearch: {
    options: {
      threads: [{ id: "t1", title: "Plan the launch", updatedAt: "2026-11-18T09:00:00Z", status: "running" }],
      now: "2026-11-18",
      shortcut: "mod+k",
      onSelect: noop,
      onNew: noop,
    },
    keys: { item: ["i:t1", "a:new"], status: ["i:t1"] },
  },

  // wave-6-task-4: Sidebar

  sidebar: { options: { label: "Chats" } },

  // wave-6-task-5: Launcher, dropped by the user

  // wave-6-task-6: Day Separator

  daySeparator: { options: { date: "2026-11-18T09:30:00Z" } },

  // wave-6-task-7: Connection Status

  connectionStatus: { options: { state: "offline", onRetry: noop } },

  // wave-6-task-8: Share Dialog

  shareDialog: { options: { link: "https://example.com/s/abc", defaultVisibility: "link", onRevoke: noop } },

  // wave-6-task-9: Message author, time and outcomes

  // wave-6-task-10: Conversation states

  // wave-6-task-11: Conversation Search

  conversationSearch: {
    options: { messages: [{ id: "m1", text: "Hello **there**" }], defaultQuery: "there", defaultOpen: true },
  },

  // Generative UI markers (AGENTS.md "Generative UI shared-file markers"): each lane adds its block's case right below its own line.

  // genui-g2: Surface and basic blocks, React and Web Components

  surface: {
    options: {
      data: {
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "s",
              catalogId: genui.basicCatalog.id,
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: [
                    "text",
                    "image",
                    "icon",
                    "video",
                    "audio",
                    "row",
                    "list",
                    "card",
                    "tabs",
                    "modal",
                    "divider",
                    "button",
                    "field",
                    "check",
                    "choice",
                    "slider",
                    "date",
                    "facts",
                    "broken",
                  ],
                },
                { id: "text", component: "Text", text: "Hello" },
                { id: "image", component: "Image", url: "https://example.com/a.png", description: "A" },
                { id: "icon", component: "Icon", name: "check" },
                { id: "video", component: "Video", url: "https://example.com/a.mp4" },
                {
                  id: "audio",
                  component: "AudioPlayer",
                  url: "https://example.com/a.mp3",
                  description: "Clip",
                },
                { id: "row", component: "Row", children: ["text"] },
                { id: "list", component: "List", children: ["text"] },
                { id: "card", component: "Card", child: "text" },
                { id: "tabs", component: "Tabs", tabs: [{ title: "One", child: "text" }] },
                { id: "modal", component: "Modal", trigger: "button", content: "text" },
                { id: "divider", component: "Divider" },
                { id: "button", component: "Button", child: "text", action: { event: { name: "go" } } },
                { id: "field", component: "TextField", label: "Name", value: "" },
                { id: "check", component: "CheckBox", label: "Agree", value: false },
                {
                  id: "choice",
                  component: "ChoicePicker",
                  label: "Pick",
                  options: [{ label: "A", value: "a" }],
                  value: [],
                },
                { id: "slider", component: "Slider", label: "Level", value: 1, max: 10 },
                { id: "date", component: "DateTimeInput", label: "When", value: "2026-01-01" },
                {
                  id: "facts",
                  "@catalogId": genuiKind.kindCatalog.id,
                  component: "Facts",
                  items: [{ label: "Weight", value: "1 kg" }],
                },
                { id: "broken", "@catalogId": genuiKind.kindCatalog.id, component: "Facts", items: [null] },
              ],
            },
          },
        ],
      },
      catalogs: [genui.basicCatalog, genuiKind.kindCatalog],
      readers: genuiKind.kindReaders,
      onAction: noop,
      streaming: true,
    },
    keys: {
      text: ["root/children/text#0"],
      image: ["root/children/image#0"],
      icon: ["root/children/icon#0"],
      video: ["root/children/video#0"],
      "audio-player": ["root/children/audio#0"],
      row: ["root/children/row#0"],
      column: ["root"],
      list: ["root/children/list#0"],
      "list-item": ["root/children/list#0/children/text#0"],
      card: ["root/children/card#0"],
      tabs: ["root/children/tabs#0"],
      modal: ["root/children/modal#0"],
      divider: ["root/children/divider#0"],
      button: ["root/children/button#0"],
      "text-field": ["root/children/field#0"],
      "check-box": ["root/children/check#0"],
      "choice-picker": ["root/children/choice#0"],
      slider: ["root/children/slider#0"],
      "date-time-input": ["root/children/date#0"],
      block: ["root/children/facts#0"],
      error: ["root/children/broken#0"],
    },
  },

  // genui-g4a: Table

  dataTable: {
    options: {
      caption: "Runs",
      columns: [
        { key: "name", label: "Name" },
        { key: "tests", label: "Tests", type: "number" },
      ],
      rows: [{ name: "unit", tests: 128 }],
      sort: { key: "tests", direction: "descending" },
      locale: "en",
    },
    keys: { column: ["name", "tests"], sort: ["name", "tests"] },
  },

  // genui-g4b: Facts

  facts: {
    options: { items: [{ label: "Weight", value: "1.24 kg", hint: "With the battery in" }], columns: 2 },
    keys: { item: ["0"] },
  },
};

const fromOf = (props) =>
  Object.values(props)
    .find((spec) => typeof spec === "object" && spec?.from)
    ?.from.split(".")[0];
const keyOf = (props) =>
  ["value", "index"].find((name) => name in props && !(typeof props[name] === "object" && props[name]?.from));

// Markup holding every slot: a slot that takes a prop from another sits inside it, and a keyed slot appears once
// per key in `keys`, or not at all without them.
function markupOf(primitive, keys = {}) {
  const slots = Object.entries(primitive.slots ?? {}).map(([name, definition]) => ({
    name,
    props: definition.props ?? {},
  }));
  const childrenOf = (parent) =>
    slots.filter(({ name, props }) => name !== "root" && (fromOf(props) ?? "root") === parent);
  const render = (slot) => {
    const key = keyOf(slot.props);
    const inner = childrenOf(slot.name).map(render).join("");
    if (!key) return `<${slot.name}>${inner}</${slot.name}>`;
    return (keys[slot.name] ?? [])
      .map((value) => `<${slot.name} ${key}="${value}">${inner}</${slot.name}>`)
      .join("");
  };
  return `<root>${childrenOf("root").map(render).join("")}</root>`;
}

// Generative UI's blocks are primitives too, exported from `./genui` rather than `./core`.
const entries = { ...core, ...genui, ...dataTable, ...facts, ...genuiSurface };
const primitives = Object.keys(entries).filter((name) => name.endsWith("Primitive"));

test("no generative UI primitive shares a name with one in ./core", () =>
  assert.deepEqual(
    [
      ...Object.keys(genui),
      ...Object.keys(dataTable),
      ...Object.keys(facts),
      ...Object.keys(genuiSurface),
    ].filter((name) => name.endsWith("Primitive") && name in core),
    [],
  ));

test("every component primitive has a server case", () => {
  assert.deepEqual(
    primitives.map((name) => name.slice(0, -"Primitive".length)).sort(),
    Object.keys(cases).sort(),
  );
});

test("every keyed slot has keys, so the server markup holds it", () => {
  const missing = primitives.flatMap((name) => {
    const { keys = {} } = cases[name.slice(0, -"Primitive".length)] ?? {};
    return Object.entries(entries[name].slots ?? {})
      .filter(([slot, definition]) => keyOf(definition.props ?? {}) && !keys[slot]?.length)
      .map(([slot]) => `${name}.${slot}`);
  });
  assert.deepEqual(missing, []);
});

for (const name of primitives) {
  const { options, keys, known = [] } = cases[name.slice(0, -"Primitive".length)] ?? {};
  test(`${name} renders on a server`, () => {
    let html;
    try {
      html = checkServer(entries[name], options, markupOf(entries[name], keys));
    } catch (error) {
      const problems = String(error.message).split("\n- ").slice(1);
      if (problems.length === 0 || !problems.every((problem) => known.includes(problem))) throw error;
      return;
    }
    assert.match(html, /^<\w+/);
  });
}
