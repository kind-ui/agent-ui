// `until` selects what a press loads late, which has to be there before the tree is read.
export type ParityStep =
  { press: string; until?: string } | { key: string; focus?: string } | { hover: string };

/**
 * Attributes one layer lacks at rest on the elements `selector` matches, through a gap in that layer's UI SDK
 * package. Each names its "UI SDK API notes" entry in `AGENTS.md`, and goes once UI SDK fixes the gap.
 */
export type KnownDifference = {
  layer: "vue" | "svelte" | "solid";
  selector: string;
  attributes: readonly string[];
  note: string;
};

/**
 * `needs` names the other components the page renders, so a layer checks it only once its manifest lists them. `ready`
 * selects what the page adds from a module it loads late, which has to be there before its tree is read.
 */
export type ParityPage = {
  c: string;
  case: string;
  interaction?: readonly ParityStep[];
  needs?: readonly string[];
  ready?: string;
  known?: readonly KnownDifference[];
};

const press = (selector: string): readonly ParityStep[] => [{ press: selector }];
const openMenu = press('[aria-haspopup="menu"]');
// The menu, then its first submenu: Model Control's models.
const openSubmenu = [...openMenu, ...press('[role="menuitem"][aria-haspopup="menu"]')];

const checkpoint = { c: "checkpoint", case: "all", interaction: press('[aria-haspopup="dialog"]') };
const confirmation = {
  c: "confirmation",
  case: "all",
  interaction: press('[data-slot="kind-confirmation-deny"]'),
};
const fileTree = {
  c: "file-tree",
  case: "all",
  interaction: press('[role="treeitem"][aria-expanded="false"]'),
};
const indicators = {
  c: "indicators",
  case: "all",
  needs: ["loader", "thinking-indicator", "typing-indicator", "streaming-text"],
};
const modelSelector = {
  c: "model-selector",
  case: "all",
  interaction: press('[data-slot="kind-model-selector-trigger"]'),
};
const question = { c: "question", case: "all", interaction: press('[role="radio"][aria-checked="false"]') };
const sidebar = { c: "sidebar", case: "all", interaction: press('[data-slot="kind-sidebar-trigger"]') };
const suggestion = { c: "suggestion", case: "all" };
// A wrapper checked only on a component's page needs that component.
const on = (page: ParityPage, component: string): ParityPage => ({ ...page, needs: [component] });
const internal = (variant: string, interaction?: readonly ParityStep[]): readonly ParityPage[] => [
  interaction ? { c: "internal", case: variant, interaction } : { c: "internal", case: variant },
];

export const parityPages: Record<string, readonly ParityPage[]> = {
  "ai-sdk-chat": [
    { c: "ai-sdk-chat", case: "chat" },
    { c: "ai-sdk-chat", case: "composer" },
    { c: "ai-sdk-chat", case: "file" },
    { c: "ai-sdk-chat", case: "steered" },
    { c: "ai-sdk-chat", case: "tools" },
    { c: "ai-sdk-chat", case: "queue" },
    { c: "ai-sdk-chat", case: "branches-history-10" },
    { c: "ai-sdk-chat", case: "resume" },
    { c: "ai-sdk-chat", case: "follow-ups" },
    { c: "ai-sdk-chat", case: "timeline" },
    { c: "ai-sdk-chat", case: "read-aloud" },
  ],
  action: [
    { c: "action", case: "all", interaction: press('[data-slot="kind-action-trigger"]') },
    { c: "action", case: "owned" },
  ],
  "add-menu": [
    { c: "add-menu", case: "all", interaction: openMenu },
    { c: "add-menu", case: "inert" },
  ],
  "approval-mode": [
    { c: "approval-mode", case: "all", interaction: openMenu },
    { c: "approval-mode", case: "learning", interaction: openMenu },
  ],
  attachments: [{ c: "composer", case: "attachments" }],
  "chain-of-thought": [
    {
      c: "chain-of-thought",
      case: "all",
      interaction: press('[data-slot="kind-chain-of-thought-item-trigger"]'),
    },
  ],
  checkpoint: [checkpoint, { ...checkpoint, case: "scoped" }],
  "code-block": [
    { c: "markdown", case: "highlight", interaction: press('[data-slot="kind-code-block-wrap"]') },
    { c: "markdown", case: "code-stream" },
  ],
  composer: [
    { c: "composer", case: "shell" },
    {
      c: "composer-steer",
      case: "text",
      interaction: press('[data-slot="kind-composer-send-menu-trigger"] [aria-haspopup="menu"]'),
      needs: ["queue", "add-menu", "model-control"],
    },
    { c: "composer", case: "full" },
    {
      c: "full-composer",
      case: "all",
      interaction: openMenu,
      needs: ["add-menu", "approval-mode", "context-bar", "dictation", "model-control", "settings-menu"],
    },
  ],
  confirmation: [confirmation],
  "connection-status": [
    { c: "connection-status", case: "offline" },
    { c: "connection-status", case: "online" },
  ],
  "context-bar": [
    { c: "context-bar", case: "all", interaction: press('[data-slot="kind-context-bar-overflow"]') },
    { c: "context-bar", case: "written" },
  ],
  "context-meter": [
    { c: "context-meter", case: "all", interaction: press('[data-slot="kind-context-meter-trigger"]') },
    { c: "context-meter", case: "high" },
    { c: "context-meter", case: "german" },
    { c: "context-meter", case: "limits", interaction: press('[data-slot="kind-context-meter-trigger"]') },
    { c: "context-meter", case: "near-cap", interaction: press('[data-slot="kind-context-meter-trigger"]') },
    {
      c: "context-meter",
      case: "compacting",
      interaction: press('[data-slot="kind-context-meter-trigger"]'),
    },
    { c: "context-meter", case: "inline" },
  ],
  conversation: [
    { c: "conversation", case: "chat" },
    { c: "conversation", case: "empty" },
    { c: "conversation", case: "welcome" },
    { c: "conversation", case: "loading" },
    { c: "conversation", case: "error" },
    { c: "conversation", case: "restore" },
  ],
  "conversation-search": [
    {
      c: "conversation-search",
      case: "preset",
      interaction: press('[data-slot="kind-conversation-search-next"]'),
    },
    { c: "conversation-search", case: "basic" },
    { c: "conversation-search", case: "markdown" },
  ],
  "day-separator": [
    { c: "day-separator", case: "all" },
    { c: "day-separator", case: "hydrate" },
  ],
  dictation: [
    { c: "dictation", case: "default" },
    { c: "dictation", case: "no-source" },
    { c: "dictation", case: "composer", needs: ["composer"] },
  ],
  document: [
    { c: "document", case: "all", interaction: press('[data-slot="kind-document-expand"]') },
    { c: "document", case: "refused" },
  ],
  feedback: [
    { c: "feedback", case: "all", interaction: press('[aria-pressed="false"]') },
    { c: "feedback", case: "controlled" },
  ],
  "file-tree": [fileTree, { c: "file-tree", case: "static" }],
  "generated-image": [
    { c: "generated-image", case: "all", interaction: press('[data-slot="kind-generated-image-trigger"]') },
  ],
  "guardrail-notice": [
    {
      c: "guardrail-notice",
      case: "all",
      interaction: press('[data-slot="kind-guardrail-notice-detail-trigger"]'),
    },
  ],
  "inline-citation": [
    { c: "inline-citation", case: "all", interaction: press('[data-slot="kind-inline-citation-trigger"]') },
  ],
  "internal-alert-dialog": [on(checkpoint, "checkpoint")],
  "internal-avatar": internal("avatar"),
  "internal-button": internal("button"),
  "internal-carousel": [on(suggestion, "suggestion")],
  "internal-checkbox": [on(question, "question")],
  "internal-collapsible": internal("collapsible", press("[aria-expanded]")),
  "internal-command": internal("command"),
  "internal-file-input": internal("file-input"),
  "internal-menu": [...internal("menu", openMenu), ...internal("menu-data", openMenu)],
  "internal-progress": internal("progress"),
  "internal-radio": [on(question, "question")],
  "internal-resizable": [on(sidebar, "sidebar")],
  "internal-scroll-area": internal("scroll-area"),
  "internal-segmented-control": [on(modelSelector, "model-selector")],
  "internal-slider": internal("slider"),
  "internal-switch": internal("switch", press('[role="switch"]')),
  "internal-textarea": [on(confirmation, "confirmation")],
  "internal-toggle": internal("toggle", press("[aria-pressed]")),
  "internal-token-input": internal("token-input"),
  "internal-toolbar": [...internal("toolbar"), ...internal("toolbar-menu", openMenu)],
  "internal-tooltip": [on(checkpoint, "checkpoint")],
  "internal-tree": [on(fileTree, "file-tree")],
  "internal-trigger-menu": internal("trigger-menu"),
  loader: [indicators],
  markdown: [
    { c: "markdown", case: "answer" },
    { c: "markdown", case: "unsafe" },
    { c: "markdown", case: "stream" },
    { c: "markdown", case: "details", interaction: press('[data-slot="kind-markdown-details-trigger"]') },
    { c: "markdown", case: "components" },
  ],
  "markdown-table": [
    {
      c: "markdown",
      case: "table",
      interaction: press('[data-slot="kind-markdown-table-formats-trigger"] [aria-haspopup="menu"]'),
    },
  ],
  message: [
    { c: "message", case: "all", interaction: press('[data-slot="kind-message-branch-next"]') },
    { c: "message", case: "no-callbacks" },
    { c: "message", case: "chat" },
    { c: "message", case: "options", interaction: openMenu },
    { c: "message", case: "author" },
    { c: "message", case: "outcomes" },
    { c: "message", case: "delivery" },
    { c: "message", case: "custom-rows" },
    { c: "message", case: "more", interaction: openMenu },
    { c: "message", case: "read-aloud", interaction: press('[data-slot="kind-message-read-aloud"] button') },
  ],
  "model-control": [
    { c: "model-control", case: "all", interaction: openSubmenu },
    { c: "model-control", case: "cost", interaction: openSubmenu },
  ],
  "model-selector": [
    modelSelector,
    { c: "model-selector", case: "groups", interaction: press('[data-slot="kind-model-selector-trigger"]') },
    { c: "model-selector", case: "logos" },
    { c: "model-selector", case: "composer", needs: ["composer"] },
    { c: "model-selector", case: "cost", interaction: press('[data-slot="kind-model-selector-trigger"]') },
    { c: "model-selector", case: "pinned", interaction: press('[data-slot="kind-model-selector-trigger"]') },
    {
      c: "model-selector",
      case: "sections",
      interaction: press('[data-slot="kind-model-selector-trigger"]'),
    },
    { c: "model-selector", case: "large", interaction: press('[data-slot="kind-model-selector-trigger"]') },
  ],
  notice: [
    { c: "notice", case: "all" },
    { c: "notice", case: "fallback" },
    { c: "notice", case: "quota" },
  ],
  picker: [
    { c: "picker", case: "all", interaction: press('[data-slot="kind-picker-trigger"]') },
    { c: "picker", case: "plain" },
  ],
  plan: [{ c: "plan", case: "all", interaction: press('[data-slot="kind-plan-trigger"]') }],
  question: [question, { c: "question", case: "typed", interaction: press('[role="switch"]') }],
  queue: [
    {
      c: "composer-steer",
      case: "docked",
      interaction: press('[data-slot="kind-queue-section-trigger"]'),
      needs: ["composer", "add-menu", "model-control"],
    },
    {
      c: "queue",
      case: "all",
      interaction: press('[data-slot="kind-queue-section-trigger"][aria-expanded="false"]'),
    },
    { c: "queue", case: "readonly" },
  ],
  reasoning: [{ c: "reasoning", case: "all", interaction: press('[data-slot="kind-reasoning-trigger"]') }],
  "reasoning-effort": [
    { c: "model-selector", case: "all", interaction: press('[role="radio"][aria-checked="false"]') },
  ],
  selection: [
    { c: "selection", case: "all" },
    { c: "selection", case: "static" },
  ],
  "settings-menu": [{ c: "settings-menu", case: "all", interaction: openMenu }],
  connectors: [{ c: "connectors", case: "all", interaction: openSubmenu }],
  "share-dialog": [
    { c: "share-dialog", case: "all", interaction: press('[data-slot="kind-share-dialog-trigger"]') },
    { c: "share-dialog", case: "linked", interaction: press('[data-slot="kind-share-dialog-trigger"]') },
  ],
  kbd: [{ c: "kbd", case: "all" }],
  "shortcuts-sheet": [
    { c: "shortcuts-sheet", case: "all", interaction: press('[data-slot="kind-shortcuts-sheet-trigger"]') },
    { c: "shortcuts-sheet", case: "empty", interaction: press('[data-slot="kind-shortcuts-sheet-trigger"]') },
  ],
  "read-aloud": [
    { c: "read-aloud", case: "all", interaction: press('[data-slot="kind-read-aloud-toggle"]') },
    { c: "read-aloud", case: "no-speech" },
  ],
  sidebar: [sidebar, { c: "sidebar", case: "end" }, { c: "sidebar", case: "saved" }],
  sources: [{ c: "sources", case: "all", interaction: press('[data-slot="kind-sources-trigger"]') }],
  "stack-trace": [
    { c: "stack-trace", case: "all", interaction: press('[data-slot="kind-stack-trace-library"]') },
    { c: "stack-trace", case: "owned" },
  ],
  status: [{ c: "status", case: "all" }],
  step: [
    { c: "step", case: "list", interaction: press('[data-slot="kind-step-trigger"]') },
    { c: "stalled", case: "all" },
  ],
  "streaming-text": [indicators],
  "change-review": [
    {
      c: "change-review",
      case: "all",
      // The second file's row: selecting it replaces the shown file.
      interaction: press('[role="treeitem"][aria-posinset="2"][aria-level="4"] > [data-slot="tree-label"]'),
    },
    { c: "change-review", case: "static" },
  ],
  "preview-frame": [
    {
      c: "preview-frame",
      case: "html",
      interaction: press('[data-slot="kind-preview-frame-viewport"][data-viewport="mobile"]'),
    },
    { c: "preview-frame", case: "scheme" },
  ],
  "tool-frame": [{ c: "tool-frame", case: "invalid" }],
  "review-thread": [
    { c: "review-thread", case: "all", interaction: press('[data-slot="kind-review-thread-reply"]') },
    { c: "review-thread", case: "resolved", interaction: press('[data-slot="kind-review-thread-toggle"]') },
  ],
  diff: [
    { c: "diff", case: "all", interaction: press('#ready [data-slot="kind-diff-undo-all"]') },
    { c: "diff", case: "live", interaction: press('[data-slot="kind-diff-collapsed"]') },
    { c: "diff", case: "single" },
    { c: "diff", case: "no-line-numbers" },
    { c: "diff", case: "split", interaction: press('[data-slot="kind-diff-whitespace-toggle"]') },
    {
      c: "diff",
      case: "long",
      interaction: press('[data-slot="kind-diff-wrap-toggle"]'),
      // UI SDK's stand-ins, which let find in page reach the lines that aren't drawn.
      ready: '[data-findable-layer] [hidden="until-found"] > [hidden="until-found"]',
    },
    {
      c: "diff",
      case: "comments",
      interaction: [{ press: '[data-slot="kind-diff-line-comment"]', until: '[data-slot="textarea"]' }],
      // The comment parts load a moment after the threads arrive.
      ready: '[data-slot="kind-diff-thread"]',
    },
  ],
  "step-group": [
    { c: "step-group", case: "all", interaction: press('#done [data-slot="kind-step-group-trigger"]') },
    { c: "step-group", case: "header", interaction: press('[data-slot="kind-step-group-header-trigger"]') },
    { c: "step-group", case: "live" },
    { c: "step-group", case: "titles" },
  ],
  subagent: [
    { c: "subagent", case: "all", interaction: press('[data-slot="kind-subagent-trigger"]') },
    { c: "subagent", case: "panel", interaction: press('[data-slot="kind-subagent-preview-trigger"]') },
  ],
  suggestion: [
    suggestion,
    { c: "suggestion", case: "custom" },
    { c: "suggestion", case: "wrap" },
    { c: "suggestion", case: "form" },
  ],
  task: [{ c: "task", case: "all", interaction: press('[data-slot="kind-task-trigger"]') }],
  terminal: [
    { c: "terminal", case: "all", interaction: press('[data-slot="kind-terminal-trigger"]') },
    { c: "terminal", case: "owned" },
    { c: "terminal", case: "stream-10" },
    { c: "terminal", case: "approval", interaction: press('[data-slot="kind-confirmation-deny"]') },
  ],
  "test-results": [
    { c: "test-results", case: "all", interaction: press('[data-slot="kind-test-results-count"]') },
    { c: "test-results", case: "refused" },
  ],
  "thinking-indicator": [indicators],
  "thread-list": [
    { c: "thread-list", case: "all", interaction: press('[data-slot="kind-thread-list-more"]') },
    { c: "thread-list", case: "ten" },
    { c: "thread-list", case: "inbox", interaction: press('[data-slot="kind-thread-list-fold"]') },
    { c: "thread-list", case: "nothing-waiting" },
    { c: "thread-list", case: "archived" },
    {
      c: "thread-list",
      case: "pinned",
      interaction: [{ hover: '[data-slot="kind-thread-list-link"]' }],
      needs: ["toaster"],
    },
    {
      c: "thread-list",
      case: "background",
      interaction: press('[data-slot="kind-thread-list-more"]'),
    },
  ],
  "thread-search": [
    { c: "thread-search", case: "all", interaction: press('[data-slot="kind-thread-search-trigger"]') },
    { c: "thread-search", case: "owned" },
  ],
  toaster: [
    { c: "toaster", case: "stack" },
    { c: "toaster", case: "all", interaction: press("#archived") },
  ],
  tool: [
    { c: "tool", case: "all", interaction: press('[data-slot="kind-tool-trigger"]') },
    { c: "tool", case: "many-10" },
  ],
  transcript: [
    { c: "transcript", case: "all" },
    { c: "transcript", case: "plain" },
  ],
  "typing-indicator": [indicators],
  uploader: [{ c: "uploader", case: "mixed" }],

  // Generative UI markers (AGENTS.md "Generative UI shared-file markers"): each lane adds its pages right below its own line.

  // genui-g2: Surface and basic blocks, React and Web Components

  "internal-dialog": internal("dialog", press('[data-slot="dialog-trigger"]')),
  "internal-select": internal("select", press('[data-slot="select-trigger"]')),
  "internal-tabs": internal("tabs", press('[role="tab"][aria-selected="false"]')),
  "internal-time-input": internal("time-input"),

  // genui-g4a: Table

  "data-table": [
    { c: "data-table", case: "all", interaction: press('[data-slot="kind-data-table-sort"]') },
    { c: "data-table", case: "owned" },
  ],

  // genui-g4b: Facts

  facts: [
    { c: "facts", case: "all" },
    { c: "facts", case: "two" },
  ],
};
