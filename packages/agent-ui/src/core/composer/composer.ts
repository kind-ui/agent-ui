import {
  announce,
  type ChangeDetails,
  type ChangeSource,
  createChange,
  createController,
  createFocusRecovery,
  createInputHistory,
  isComposing,
  matchesShortcut,
  type SlotDefinition,
  type ValueStorage,
} from "@ui-sdk/core";
import {
  createFileInputController,
  type FileInputOptions,
  type FileInputValueChangeReason,
} from "@ui-sdk/core/file-input";
import {
  createMenuController,
  type MenuActionDetails,
  type MenuController,
  type MenuOpenChangeReason,
} from "@ui-sdk/core/menu";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { ariaKeyshortcuts, formatShortcut } from "@ui-sdk/core/shortcuts";
import { matchRanges } from "@ui-sdk/core/text-match";
import {
  createTokenInputController,
  defaultCodec,
  fromText,
  type TextRange,
  type TokenCodec,
  type TokenInputController,
  type TokenInputOptions,
  type TokenInputValue,
  toLabel,
  toText,
} from "@ui-sdk/core/token-input";
import {
  createTriggerMenuController,
  type TextEditorAdapter,
  type TriggerDefinition,
  type TriggerMenuController,
  type TriggerMenuSelectDetails,
} from "@ui-sdk/core/trigger-menu";
import { actionSource } from "../action-source.js";
import type { AttachmentItem, AttachmentsOptions } from "../attachments/index.js";
import { type ComposedHandler, hearComposed } from "../composed-events.js";
import { fitChips } from "../context-bar/fit.js";
import { definePrimitive } from "../define-primitive.js";
import { type FileIntake, forwardFileInputEvents } from "../file-input-events.js";
import { memo } from "../memo.js";
import { cancel, enter, exit, type MotionMode, resize } from "../motion/index.js";
import { createPendingAction } from "../pending.js";
import { noteSending } from "../sending.js";
import { registerTestDriver } from "../test-hooks.js";
import {
  type BindHeldQueue,
  bindTextTarget,
  type HeldMessage,
  TAKE_BACK_SHORTCUT,
  type TextInsertReason,
  takeBackText,
} from "../text-target.js";
import { WORDS } from "../words.js";
import { bindActionContent } from "./action-content.js";
import {
  type ComposerAttachment,
  type ComposerDraft,
  type ComposerToken,
  type ComposerTriggerItem,
  draftAfterSettle,
  emptyDraft,
  isSubmittable,
  readSavedDraft,
  sameDraft,
  saveDraft,
} from "./draft.js";
import { composerControlBoxes, warnUnplacedChildren } from "./grid.js";
import { focusedIn, isElsewhere, listenForPagePaste } from "./page-focus.js";
import { tokenSelection } from "./selection.js";
import {
  type ComposerCommand,
  type ComposerMentionCategory,
  type ComposerTrigger,
  type ComposerTriggerRow,
  type ComposerTriggerScopes,
  composerTriggers,
} from "./triggers.js";

/**
 * `"input-change"`: typing, tokens or `setValue` with an event. `"history-key"`: ArrowUp or ArrowDown brought
 * back an earlier prompt. `"picker"`, `"drop"`, `"paste"`, `"reset"`: File Input attached files.
 * `"remove-press"`: an attachment was removed. `"submit"`: a resolved submission cleared the draft.
 * `"restore"`: the draft saved under `draftKey` came back. `"discard-press"`: Discard emptied it.
 * `"dictation"`: a Dictation inside the composer added its text. `"queue-edit"`: a docked Queue's Edit, Alt+Up or a
 * Message's Withdraw gave back a message that wasn't sent. `"upload"`: an attachment's upload finished, failed or
 * started again. `"imperative"`: an `api` call without an event.
 */
export type ComposerValueChangeReason =
  | "input-change"
  | "upload"
  | "history-key"
  | "suggestion"
  | FileInputValueChangeReason
  | "submit"
  | "hold"
  | "stash"
  | "unstash"
  | "restore"
  | "discard-press"
  | TextInsertReason;

/**
 * How a draft goes while a turn runs: `"steer"` into the turn at the agent's next step, `"queue"` after it ends, or
 * `"stop-and-send"`, which ends the turn and starts a new one with the draft.
 */
export type ComposerSteerMode = "steer" | "queue" | "stop-and-send";

/** `onSteer`'s details: the mode, what caused it and who. */
export type ComposerSteerDetails = {
  mode: ComposerSteerMode;
  reason: "send-press" | "send-key" | "item-press" | "imperative";
  event?: Event;
  source: ChangeSource;
};

export type ComposerOptions = {
  /** A host-owned editor in place of ComposerInput. */
  editor?: ComposerEditor | undefined;
  /** A handle from `createComposerController()` for editing and focusing the prompt. */
  controller?: ComposerController;
  /** The draft. Passing it controls it: change it in `onValueChange`. Don't pass it with `defaultValue`. */
  value?: ComposerDraft;
  /** The draft at first, when `value` isn't passed. */
  defaultValue?: ComposerDraft;
  /** Called when the draft changes, with what caused it. Cancel `details` to refuse the change. */
  onValueChange?: (value: ComposerDraft, details: ChangeDetails<ComposerValueChangeReason>) => void;
  /**
   * Called with the draft when it's sent. Return a promise to keep the composer pending: resolving clears the
   * draft unless it changed meanwhile, and rejecting keeps it. Otherwise the draft clears right away.
   * Use this argument as the submitted draft, including when you control `value`.
   */
  onSubmit?: (draft: ComposerDraft) => unknown;
  /** Holds one follow-up during a run in a docked, hostless Queue. Does not replace `onSteer`. */
  holdSend?: boolean;
  /** Lets the writer park one draft per conversation for the life of this Composer. */
  draftStash?: boolean;
  /** Overrides the displayed and active keyboard shortcut for a send-menu item. */
  sendShortcuts?: Partial<Record<ComposerSteerMode, string>>;
  /**
   * Called when Stop is pressed. While it's set, Stop takes Send's place during a pending submission and while
   * `running`.
   */
  onStop?: (() => void) | undefined;
  /**
   * Whether the agent's turn is running. Stop shows while it is (with `onStop`), and Enter never sends a new turn:
   * with `onSteer`, a draft goes into the running turn instead.
   * @default false
   */
  running?: boolean;
  /**
   * Called with the draft when someone sends it while `running`, with `details.mode`: `"steer"` into the turn,
   * `"queue"` after it (add it to your Queue), or `"stop-and-send"` (stop the turn and send it as a new one). Return
   * a promise to lock sending until it settles: resolving clears what was sent, keeping anything typed since, and
   * rejecting keeps the draft. While it's set and a turn runs, Send shows beside Stop once there's text.
   */
  onSteer?: ((draft: ComposerDraft, details: ComposerSteerDetails) => unknown) | undefined;
  /**
   * What Send and Enter do while `running`. The other mode is in Send's menu and on Alt+Enter.
   * @default "steer"
   */
  steerMode?: "steer" | "queue";
  /**
   * The ways to send while `running` that your host has: leave out `"steer"` when it can't reach the running turn,
   * or `"queue"` when it can't queue. `steerMode` falls back to the first; an empty list reads as both.
   * @default ["steer", "queue"]
   */
  steerModes?: readonly ("steer" | "queue")[];
  /**
   * Offers Stop and send in Send's menu, and on Shift+Mod+Enter.
   * @default true when `onStop` and `onSteer` are set and `steerModes` has `"steer"`
   */
  stopAndSend?: boolean;
  /**
   * Which keys send. With `"enter"`, Shift+Enter starts a new line; with `"mod-enter"`, Enter does.
   * @default "enter"
   */
  submitOn?: "enter" | "mod-enter";
  /** Maximum visible characters (grapheme clusters), including token labels. An over-limit draft stays editable. */
  maxLength?: number;
  /** A prompt preview for an empty editor. Tab inserts it without sending. */
  suggestion?: string;
  /** Replaces supported credential formats in pasted text with non-revealable chips. */
  redactSecrets?: boolean;
  /** What typing `@` suggests. A category, an item with `items`, lists its own items once chosen. */
  mentions?: readonly (ComposerTriggerItem | ComposerMentionCategory)[];
  /** What typing `/` at the start of a line suggests. */
  commands?: readonly ComposerCommand[];
  /** Suggestions for other characters. Built-in mentions and commands take precedence for `@` and `/`. */
  triggers?: readonly ComposerTrigger[];
  /** The file types to accept, like the `accept` attribute. Other files attach with an error. */
  accept?: string;
  /** The largest file to accept, in bytes. Larger files attach with an error. */
  maxSize?: number;
  /**
   * Uploads each file as it attaches, so it's ready before the draft is sent. Report how far it has come, from 0 to
   * 100, through `onProgress`, and stop when `signal` aborts: removing the file or unmounting aborts it. What it
   * resolves with becomes the attachment's `uploaded`; a rejection marks it `error: "upload"`, and Retry starts it
   * again. Nothing sends while a file uploads.
   */
  upload?: (file: File, context: { signal: AbortSignal; onProgress: (progress: number) => void }) => unknown;
  /** Earlier prompts, oldest first, that ArrowUp brings back. */
  history?: readonly string[];
  /**
   * Names the conversation whose draft `draftStorage` keeps. With both, an uncontrolled draft's text and tokens are
   * saved as they change, and a composer that mounts with an empty draft, or whose `draftKey` changes while it's
   * empty, gets that key's draft back. A controlled `value` is never saved or restored.
   */
  draftKey?: string;
  /**
   * Where drafts are kept, from UI SDK's `createLocalStorage` or `createSessionStorage`. One storage holds every
   * `draftKey`'s draft. Storage that fails is ignored.
   */
  draftStorage?: ValueStorage;
  /**
   * Takes a paste anywhere on the page outside a text field, dialog or menu into the prompt: its text at the end,
   * its files attached, and focus.
   * @default false
   */
  focusOnPaste?: boolean;
  /**
   * Focuses the prompt as the composer mounts and when `draftKey` changes, as a conversation opens, unless focus is
   * in a text field, dialog or menu elsewhere.
   * @default false
   */
  focusOnOpen?: boolean;
  /**
   * Stops editing, attaching, sending and every agent action.
   * @default false
   */
  disabled?: boolean;
  /**
   * Makes an agent ask a person before it runs any composer action, unless the host's `allow` lets it through.
   * @default true
   */
  agentConfirm?: boolean;
  /**
   * `"auto"` follows `prefers-reduced-motion`.
   * @default "auto"
   */
  motion?: MotionMode;
};

export type ComposerState = {
  editor: ComposerEditor | undefined;
  holdReady: boolean;
  holdSend: boolean;
  held: boolean;
  stashed: boolean;
  canStash: boolean;
  maxLength: number | undefined;
  suggestion: string | undefined;
  redactSecrets: boolean;
  /** The draft: its text, tokens and attachments. */
  value: ComposerDraft;
  /** Whether a submission is in flight; Send is locked until it settles. */
  pending: boolean;
  /** Whether the attachments part is collapsing after its last chip was removed; it stays shown until it ends. */
  attachmentsClosing: boolean;
  hostAttachments: "ready" | "blocked" | undefined;
  /** Whether the draft came back from `draftStorage` and hasn't been edited since; "Draft restored" shows. */
  restored: boolean;
  /** Whether `onStop` is set, so Stop takes Send's place while pending or running. */
  canStop: boolean;
  /** The `running` option. */
  running: boolean;
  /** Whether `running` and `onSteer` are both set, so Send shows beside Stop once there's text. */
  canSteer: boolean;
  /** The `steerMode` option, one of `steerModes`. */
  steerMode: "steer" | "queue";
  /** The `steerModes` option. */
  steerModes: readonly ("steer" | "queue")[];
  /** Whether Stop and send is offered. */
  stopAndSend: boolean;
  /** Whether a pending submission carries attachments, so Stop reads "Cancel sending". */
  uploading: boolean;
  /** How far each attachment still uploading has come, from 0 to 100, by its `id`. */
  uploads: Readonly<Record<string, number>>;
  /** Whether `upload` is set. */
  canUpload: boolean;
  /** Whether a steer, queue or stop-and-send is in flight; sending is locked until it settles. */
  steerPending: boolean;
  /** Whether Send's menu is open. */
  sendMenuOpen: boolean;
  /** The label of the category whose items the Trigger Menu lists, like "Files", else `null`. */
  triggerCategory: string | null;
  /** How many of the controls part's controls fit in the row, or `null` when all of them do. */
  controlsFit: number | null;
  /** The keys of each way to send, in the platform's symbols; `null` on the server and until the root binds. */
  keys: ComposerKeys | null;
  /** The options of the same name, with their defaults. */
  focusOnPaste: boolean;
  disabled: boolean;
  submitOn: "enter" | "mod-enter";
  agentConfirm: boolean;
  mentions: ComposerOptions["mentions"];
  triggers: ComposerOptions["triggers"];
  commands: ComposerOptions["commands"];
  accept: string | undefined;
  maxSize: number | undefined;
  motion: MotionMode;
};

type TokenToInsert = Omit<ComposerToken, "id">;

export type ComposerController = {
  /** Inserts literal text, replacing the selection at the caret or appending at the end. */
  insertText: (text: string, at?: "caret" | "end") => void;
  /** Focuses the editor at an endpoint or at a UTF-16 offset, counting each token as one. */
  focusEditor: (at?: "start" | "end" | number) => void;
  /** The editor's selection in the same offsets, null without a selection, or undefined while detached. */
  getSelection: () => TextRange | null | undefined;
};

/** Makes a handle for the composer's `controller` option. */
export const createComposerController = (): ComposerController => createController<ComposerController>();

export type ComposerApi = ComposerController & {
  bindHostEditor: () => () => void;
  hostKeydown: (event: KeyboardEvent) => void;
  /** The current draft; the owner's `value` when controlled. */
  getValue: () => ComposerDraft;
  /** Replaces the draft. A string replaces only the text and keeps the attachments. Returns whether the change was accepted. */
  setValue: (value: ComposerDraft | string, event?: Event) => boolean;
  /**
   * Adds text at the end of the draft, after a space, as a Dictation inside the composer does with what it heard.
   * `source`, `"programmatic"` by default, is who caused it, as the change's details report. With `"queue-edit"`, as
   * a docked Queue's Edit gives a message back, the text goes on its own line and the caret after it. Returns whether
   * the change was accepted.
   */
  appendText: (text: string, source?: ChangeSource, reason?: TextInsertReason) => boolean;
  /** Leaves a category's list for every mention, as Backspace past its start does. */
  triggerBack: () => void;
  /** An item of the list the Trigger Menu shows; its label disambiguates values reused across levels. */
  triggerRow: (value: string, label?: string) => ComposerTriggerRow | undefined;
  /** The Trigger Menu's events on Web Components, heard by the trigger-menu slot through `hearComposed`. */
  triggerEvents: Record<string, ComposedHandler>;
  /** Inserts a mention or command at the caret. Returns whether it was inserted. */
  insertToken: (token: TokenToInsert) => boolean;
  /** Removes an attachment from the draft by its `id`. Returns whether the change was accepted. */
  removeAttachment: (id: string, event?: Event) => boolean;
  /** Sends the draft, unless there's nothing to send, it's pending or disabled, or `onSubmit` isn't set. */
  submit: (event?: Event) => void;
  /** Calls `onStop`. Offered only while a submission is pending or a turn is running, and `onStop` is set. */
  readonly stop: ((event?: Event) => void) | undefined;
  /**
   * Sends the draft into the running turn through `onSteer`. Offered only while `running` and `onSteer` are set,
   * nothing is in flight, and there's something to send.
   */
  readonly steer: ((event?: Event) => void) | undefined;
  /** Sends the draft after the running turn, through `onSteer`. Offered when `steer` is. */
  readonly queue: ((event?: Event) => void) | undefined;
  /** Stops the turn and sends the draft as a new one, through `onSteer`. Offered when `steer` is and `stopAndSend` is on. */
  readonly stopAndSend: ((event?: Event) => void) | undefined;
  /** Sends as Enter does: in `steerMode` while a turn runs and `onSteer` is set, else through `onSubmit`. */
  sendDraft: (event?: Event) => void;
  /** Handles Alt+Enter, Shift+Mod+Enter and Alt+Up in the editor. Returns whether it took the key. */
  sendKeydown: (event: KeyboardEvent) => boolean;
  /** Drives Send's menu. */
  sendMenu: MenuController;
  /** Send's menu's events on Web Components, heard by the send-menu slot through `hearComposed`. */
  sendMenuEvents: Record<string, ComposedHandler>;
  /** Empties a restored draft and removes it from `draftStorage`. Offered only while "Draft restored" shows. */
  readonly discardDraft: ((event?: Event) => void) | undefined;
  /** Parks the draft until `restoreStash` returns it. */
  readonly stashDraft: ((event?: Event) => boolean) | undefined;
  /** Restores the parked draft without replacing an active draft. */
  readonly restoreStash: ((event?: Event) => boolean) | undefined;
  /** @internal */
  bindHeldQueue: BindHeldQueue;
  ownsDraft: () => boolean;
  /**
   * Takes the page's pastes with `focusOnPaste`, and focuses the prompt with `focusOnOpen`, while the root is in the
   * page. Returns a cleanup.
   */
  bindPageFocus: (root: HTMLElement) => () => void;
  /** Restores the saved draft and keeps saving it while the root is in the page. Returns a cleanup. */
  bindDraft: () => () => void;
  /** Drives the Token Input; render layers pass it as its `controller`. */
  tokenInput: TokenInputController;
  /** Opens the `@` and `/` menus and chooses from them for `@kind-ui/agent-ui/testing`. The root registers it. */
  triggerDriver: ComposerTriggerDriver;
  /** Takes in what File Input accepted or rejected. */
  intake: FileIntake;
  /**
   * Starts syncing the draft and the Token Input once the Token Input has attached the controller, which can happen
   * after the input part binds (web, and Vue, whose template ref binds before the nested Token Input mounts); the input
   * part tries again a microtask after it binds. Returns a cleanup; calling it again while connected does nothing.
   */
  connectInput: () => () => void;
  history: ReturnType<typeof createInputHistory<string>>;
  recovery: ReturnType<typeof createFocusRecovery>;
  /** Moves focus to the editor when Discard leaves while focused. */
  discardRecovery: ReturnType<typeof createFocusRecovery>;
  /** Plays Send's entrance when it comes back from Stop, not when the composer mounts. */
  enterSubmit: (el: HTMLElement) => void;
  /** Eases the input part's height as the prompt grows or shrinks a line. Returns a cleanup. */
  bindHeight: (el: HTMLElement) => () => void;
  /** Measures the controls part's controls and keeps as many in the row as fit. Returns a cleanup. */
  bindControls: (el: HTMLElement, count: () => number) => () => void;
  /** Expands the attachments part as its first chip arrives, and collapses it once the last is removed. */
  bindAttachments: (el: HTMLElement) => () => void;
  /** Each part's state for render functions, kept while what it's built from stays the same. */
  partState: {
    root: (state: ComposerState) => ComposerRootState;
    input: (state: ComposerState) => ComposerInputState;
    triggerMenu: (state: ComposerState) => ComposerTriggerMenuState;
    attachments: (state: ComposerState, props?: ComposerAttachmentsProps) => ComposerAttachmentsState;
    steer: (state: ComposerState) => ComposerSteerState;
    sendMenu: (state: ComposerState) => ComposerSendMenuState;
    sendMenuTrigger: (state: ComposerState) => ComposerSendMenuTriggerState;
  };
};

/** The keys of each way to send, as `formatShortcut` shows them, and for `aria-keyshortcuts`. */
export type ComposerKeys = Record<ComposerSteerMode, { label: string; aria: string }>;

/** What the steer slot hands render functions: Send's words while a turn runs. */
export type ComposerSteerState = { label: string };

/** A row of Send's menu: a way to send, its words, its keys, and whether it's `steerMode`. */
export type ComposerSendItem = {
  value: ComposerSteerMode;
  label: string;
  description: string;
  shortcut: string;
  checked: boolean;
};

/** What the send-menu slot hands UI SDK Menu, and its rows. On Web Components, write the Menu's keys onto the `ui-menu`. */
export type ComposerSendMenuState = {
  controller: MenuController;
  open: boolean;
  onOpenChange: (open: boolean, details: ChangeDetails<MenuOpenChangeReason>) => void;
  onAction: (value: string, details: MenuActionDetails) => void;
  items: ComposerSendItem[];
};

/** How many controls the controls part holds, in order. */
export type ComposerControlsProps = { count: number };

/** How many of the controls part's controls show in the row; the rest go in "More controls". */
export type ComposerControlsState = { shown: number };

/** What the controls-more slot hands the trigger of the popover that holds the controls that don't fit. */
export type ComposerControlsMoreState = { "aria-label": string };

/** What the send-menu-trigger slot hands UI SDK's `MenuTrigger`. */
export type ComposerSendMenuTriggerState = { "aria-label": string; disabled: boolean };

export type ComposerRootState = {
  /** Props for the File Input around the form's content. */
  fileInput: Pick<
    FileInputOptions,
    "accept" | "maxSize" | "multiple" | "disabled" | "onValueChange" | "onReject" | "controller"
  >;
};

export type ComposerInputState = {
  hasLengthLimit: boolean;
  /** Props for the Token Input inside the input part. */
  tokenInput: Pick<
    TokenInputOptions,
    "controller" | "defaultValue" | "submitShortcut" | "disabled" | "codec"
  >;
};

/** What `@kind-ui/agent-ui/testing` drives a composer's `@` and `/` menus through. */
export type ComposerTriggerDriver = {
  /** Writes `trigger` and `query` at the caret and opens the menu for them. */
  open: (trigger: string, query: string) => void;
  isOpen: () => boolean;
  /** The open list's items, as the menu lists them. */
  items: () => { value: string; label: string }[];
  /** Chooses an item of the open menu by its value, as Enter on it does. */
  choose: (value: string) => boolean;
};

/** Props for the Trigger Menu. */
export type ComposerTriggerMenuState = {
  triggers: TriggerDefinition[];
  editor?: TextEditorAdapter;
  controller: TriggerMenuController;
  onOpenChange: (open: boolean) => void;
  onSelect: (value: string, details: TriggerMenuSelectDetails) => void;
};

export type ComposerEditor = TextEditorAdapter & {
  /** Reads the editor's text and tokens. A plain-text editor returns `[text]`. */
  getValue: () => TokenInputValue;
  /** Writes the accepted draft back to the editor. */
  setValue: (value: TokenInputValue) => void;
  /** Focuses the editor at an endpoint or at a text offset. */
  focus: (at: "start" | "end" | number) => void;
};

/**
 * Props for the Attachments inside the attachments part. `onRemove` and `onRetry` are left out while the composer is
 * disabled, and focus goes to the editor when the last chip leaves.
 */
export type ComposerAttachmentsState = Required<
  Pick<AttachmentsOptions, "items" | "motion" | "focusFallback">
> &
  Pick<AttachmentsOptions, "onRemove" | "onRetry">;

export type ComposerAttachmentsProps = {
  [Key in "items" | "onRemove" | "onRetry"]?: AttachmentsOptions[Key] | undefined;
};

type ComposerSlot<Public extends object = Record<never, never>> = SlotDefinition<
  ComposerState,
  ComposerApi,
  BaseSlotProps,
  Public
>;

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ComposerPrimitive = ReturnType<
  typeof definePrimitive<
    ComposerOptions,
    ComposerState,
    ComposerApi,
    {
      root: ComposerSlot<ComposerRootState>;
      input: ComposerSlot<ComposerInputState>;
      "length-alert": ComposerSlot;
      "trigger-menu": ComposerSlot<ComposerTriggerMenuState>;
      "trigger-heading": ComposerSlot<{ label: string }>;
      "trigger-back": ComposerSlot;
      attachments: SlotDefinition<
        ComposerState,
        ComposerApi,
        BaseSlotProps & ComposerAttachmentsProps,
        ComposerAttachmentsState
      >;
      submit: ComposerSlot;
      steer: ComposerSlot<ComposerSteerState>;
      "send-menu": ComposerSlot<ComposerSendMenuState>;
      "send-menu-trigger": ComposerSlot<ComposerSendMenuTriggerState>;
      controls: SlotDefinition<
        ComposerState,
        ComposerApi,
        ComposerControlsProps & BaseSlotProps,
        ComposerControlsState
      >;
      "controls-more": ComposerSlot<ComposerControlsMoreState>;
      stop: ComposerSlot;
      restored: ComposerSlot;
      discard: ComposerSlot;
      stash: ComposerSlot;
      "restore-stash": ComposerSlot;
    }
  >
>;

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof (value as PromiseLike<unknown> | null)?.then === "function";

// A token parsed from text has no id until the Token Input holds it.
const tokensOf = (segments: TokenInputValue): ComposerToken[] =>
  segments.flatMap((segment, index) =>
    typeof segment !== "string" &&
    (segment.type === "mention" || segment.type === "command" || segment.type === "redacted")
      ? [{ id: segment.id ?? String(index), kind: segment.type, value: segment.value, label: segment.label }]
      : [],
  );

// The editor counts a token as one offset.
const lengthOf = (segments: TokenInputValue) =>
  segments.reduce((length, segment) => length + (typeof segment === "string" ? segment.length : 1), 0);

// One array per set, so a sync that keeps them changes no state.
const STEER_MODES = { both: ["steer", "queue"], steer: ["steer"], queue: ["queue"] } as const;

const presentation = (options: ComposerOptions) => {
  const running = options.running ?? false;
  const { steerModes: modes } = options;
  const steerModes: readonly ("steer" | "queue")[] =
    modes?.includes("steer") === modes?.includes("queue")
      ? STEER_MODES.both
      : STEER_MODES[modes?.includes("steer") ? "steer" : "queue"];
  const wanted = options.steerMode === "queue" ? "queue" : "steer";
  return {
    canStop: options.onStop !== undefined,
    running,
    canSteer: running && options.onSteer !== undefined,
    holdSend: !!options.holdSend && !!options.onSubmit && !options.onSteer,
    canStash: !!options.draftStash,
    steerMode: steerModes.includes(wanted) ? wanted : (steerModes[0] as "steer" | "queue"),
    steerModes,
    stopAndSend:
      options.stopAndSend ??
      (options.onStop !== undefined && options.onSteer !== undefined && steerModes.includes("steer")),
    focusOnPaste: options.focusOnPaste ?? false,
    disabled: options.disabled ?? false,
    submitOn: options.submitOn ?? "enter",
    maxLength:
      Number.isSafeInteger(options.maxLength) && (options.maxLength as number) >= 0
        ? options.maxLength
        : undefined,
    suggestion: options.suggestion?.trim() || undefined,
    editor: options.editor,
    redactSecrets: loadsScanner(options.redactSecrets),
    agentConfirm: options.agentConfirm ?? true,
    mentions: options.mentions,
    triggers: options.triggers,
    commands: options.commands,
    accept: options.accept,
    maxSize: options.maxSize,
    canUpload: options.upload !== undefined,
    motion: options.motion ?? "auto",
  };
};

/** The keys that send in each mode: `steerMode` on Enter (Mod+Enter under `"mod-enter"`), the other on Alt+Enter. */
const sendShortcuts = (submitOn: ComposerState["submitOn"], mode: ComposerState["steerMode"]) => {
  const primary = submitOn === "mod-enter" ? "mod+Enter" : "Enter";
  return {
    steer: mode === "steer" ? primary : "alt+Enter",
    queue: mode === "queue" ? primary : "alt+Enter",
    "stop-and-send": "shift+mod+Enter",
  } satisfies Record<ComposerSteerMode, string>;
};

const sendOverride = (shortcut: string | undefined, submitOn: ComposerState["submitOn"]) =>
  shortcut &&
  ariaKeyshortcuts(shortcut) !== ariaKeyshortcuts(submitOn === "mod-enter" ? "mod+Enter" : "Enter")
    ? shortcut
    : undefined;

const keysOf = (
  submitOn: ComposerState["submitOn"],
  mode: ComposerState["steerMode"],
  overrides: ComposerOptions["sendShortcuts"],
): ComposerKeys => {
  const shortcuts = sendShortcuts(submitOn, mode);
  // The Return symbol reads as an arrow, or as an emoji in some fonts, so the key is spelled out: "⌥ Enter".
  const keys = (shortcut: string) => ({
    label: formatShortcut(shortcut)
      .replace(/(?<=[\u2325\u21e7\u2318\u2303])[\u21a9\u23ce]/u, " Enter")
      .replace(/[\u21a9\u23ce]/u, "Enter"),
    aria: ariaKeyshortcuts(shortcut),
  });
  return {
    steer: keys(sendOverride(overrides?.steer, submitOn) ?? shortcuts.steer),
    queue: keys(sendOverride(overrides?.queue, submitOn) ?? shortcuts.queue),
    "stop-and-send": keys(sendOverride(overrides?.["stop-and-send"], submitOn) ?? shortcuts["stop-and-send"]),
  };
};

const offers = (state: ComposerState, mode: ComposerSteerMode) =>
  mode === "stop-and-send" ? state.stopAndSend : state.steerModes.includes(mode);

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const pastLimit = memo((text: string, limit: number) => {
  for (const _ of graphemes.segment(toLabel(fromText(text)))) if (--limit < 0) return true;
  return false;
});
const exceedsLength = ({ maxLength, value }: ComposerState) =>
  maxLength !== undefined && pastLimit(value.text, maxLength);

let scan: typeof import("./redact.js").scanPaste | undefined;
let scannerRequested = false;
function loadsScanner(enabled: boolean | undefined) {
  if (enabled && !scannerRequested) {
    scannerRequested = true;
    import("./redact.js").then(
      (module) => {
        scan = module.scanPaste;
      },
      () => {},
    );
  }
  return !!enabled;
}
const say = (message: string) => announce(message, { priority: "assertive" });
// Until the scanner loads, a paste fails closed as one chip.
const scanPaste = (text: string, decode?: TokenCodec["parse"]): TokenInputValue => {
  if (scan || !text) return scan ? scan(text, say, decode) : [];
  const label = "Paste could not be scanned";
  say(label);
  return [{ type: "redacted", value: "secret", label }];
};

const redactingCodec = { ...defaultCodec, parse: (text: string) => scanPaste(text, defaultCodec.parse) };

/** Whether the draft fits, has something to send and has no file still uploading. */
const hasContent = (state: ComposerState) => isSubmittable(state.value) || state.hostAttachments === "ready";
const sendable = (state: ComposerState) =>
  !exceedsLength(state) &&
  hasContent(state) &&
  state.hostAttachments !== "blocked" &&
  Object.keys(state.uploads).length === 0;

const canHold = (state: ComposerState) => state.holdSend && state.holdReady && !state.hostAttachments;
const showsSend = (state: ComposerState) =>
  (state.canSteer || (state.running && canHold(state))) &&
  (hasContent(state) || state.hostAttachments === "blocked");
const draftEmpty = (draft: ComposerDraft) => draft.text === "" && draft.attachments.length === 0;
const canStashDraft = (state: ComposerState) =>
  state.canStash &&
  !state.disabled &&
  !state.pending &&
  !state.steerPending &&
  !Object.keys(state.uploads).length;

export const composerPrimitive: ComposerPrimitive = definePrimitive({
  name: "kind-composer",
  options: {
    controller: "value",
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    onSubmit: "action",
    holdSend: "boolean",
    editor: "value",
    sendShortcuts: "value",
    draftStash: "boolean",
    onStop: "callback",
    running: "boolean",
    onSteer: "action",
    steerMode: "string",
    steerModes: "value",
    stopAndSend: "boolean",
    submitOn: "string",
    maxLength: "number",
    suggestion: "string",
    redactSecrets: "boolean",
    mentions: "value",
    triggers: "value",
    commands: "value",
    accept: "string",
    maxSize: "number",
    upload: "value",
    history: "value",
    draftKey: "string",
    draftStorage: "value",
    focusOnPaste: "boolean",
    focusOnOpen: "boolean",
    disabled: "boolean",
    agentConfirm: "boolean",
    motion: "string",
  },
  state: (options: ComposerOptions): ComposerState => {
    if (options.value !== undefined && options.defaultValue !== undefined) {
      throw new TypeError("Composer: value and defaultValue are mutually exclusive");
    }
    return {
      ...presentation(options),
      value: options.value ?? options.defaultValue ?? emptyDraft(),
      pending: false,
      holdReady: false,
      held: false,
      stashed: false,
      attachmentsClosing: false,
      hostAttachments: undefined,
      restored: false,
      uploading: false,
      uploads: {},
      steerPending: false,
      sendMenuOpen: false,
      triggerCategory: null,
      controlsFit: null,
      keys: null,
    };
  },
  sync: (options: ComposerOptions) => ({
    ...presentation(options),
    ...(options.value === undefined ? {} : { value: options.value }),
  }),
  controlled: ["value"],
  api: (context): ComposerApi => {
    const { store } = context;
    const change = createChange(context);
    const controller = createTokenInputController();
    const editor = () => store.get().editor ?? controller.editor;
    const editorValue = () => store.get().editor?.getValue() ?? controller.getValue();
    const selection = () => {
      const target = editor();
      if (!target.element) return null;
      return target.selection() ?? (!store.get().editor ? tokenSelection(target.element) : null);
    };
    const focusAt = (at: "start" | "end" | number) => {
      if (store.get().disabled || !editor().element) return;
      const host = store.get().editor;
      const focus = host?.focus.bind(host);
      if (typeof at !== "number") {
        if (focus) focus(at);
        else controller.focus({ at });
        return;
      }
      if (!Number.isFinite(at) || editor().composing()) return;
      const offset = Math.max(0, Math.min(lengthOf(editorValue()), Math.trunc(at)));
      if (focus) focus(offset);
      else {
        focusAt("end");
        controller.insert([], { at: { start: offset, end: offset } });
      }
    };
    const tokenInput = controller;
    let destroyed = false;
    context.onDestroy(() => {
      destroyed = true;
      noteSending(context, false);
    });

    const setValue = (value: ComposerDraft | string, event?: Event) => {
      const next =
        typeof value === "string"
          ? { text: value, tokens: tokensOf(fromText(value)), attachments: store.get().value.attachments }
          : value;
      return change("value", next, event ? { reason: "input-change", event } : { reason: "imperative" });
    };

    // Text appended after its cause ended, like a dictation's source finishing, reports who caused it.
    let appendSource: ChangeSource = "programmatic";
    const appended = createChange(context, () => appendSource);
    const appendText = (
      text: string,
      source: ChangeSource = "programmatic",
      reason: TextInsertReason = "dictation",
    ) => {
      const { value, disabled } = store.get();
      const words = text.trim();
      if (disabled || !words) return false;
      const joiner = reason === "queue-edit" ? "\n" : " ";
      const joined = value.text.trim() ? `${value.text.trimEnd()}${joiner}${words}` : words;
      appendSource = source;
      const changed = appended(
        "value",
        { ...value, text: joined, tokens: tokensOf(fromText(joined)) },
        { reason },
      );
      if (changed && reason === "queue-edit") focusAt("end");
      return changed;
    };

    // Uploads still running, by attachment id. One whose attachment leaves the draft is aborted.
    const running = new Map<string, AbortController>();
    const setProgress = (id: string, progress: number | undefined) => {
      const { [id]: _, ...uploads } = store.get().uploads;
      store.set({ uploads: progress === undefined ? uploads : { ...uploads, [id]: progress } });
    };
    const patchAttachment = (id: string, patch: (item: ComposerAttachment) => ComposerAttachment) => {
      const { value } = store.get();
      if (!value.attachments.some((item) => item.id === id)) return false;
      return change(
        "value",
        { ...value, attachments: value.attachments.map((item) => (item.id === id ? patch(item) : item)) },
        { reason: "upload" },
      );
    };
    // Ids whose upload started and hasn't been retried, so an owner that ignores the result doesn't upload again.
    const started = new Set<string>();
    const startUpload = (item: ComposerAttachment) => {
      const { upload } = context.options();
      if (!upload) return;
      const controller = new AbortController();
      started.add(item.id);
      running.set(item.id, controller);
      setProgress(item.id, 0);
      const current = () => running.get(item.id) === controller;
      const finish = () => {
        if (!current()) return false;
        running.delete(item.id);
        setProgress(item.id, undefined);
        return true;
      };
      const onProgress = (progress: number) => {
        if (current()) setProgress(item.id, Math.min(100, Math.max(0, progress)));
      };
      Promise.resolve()
        .then(() => upload(item.file, { signal: controller.signal, onProgress }))
        .then(
          (uploaded) =>
            finish() && patchAttachment(item.id, ({ error: _, ...rest }) => ({ ...rest, uploaded })),
          () => {
            if (!finish()) return;
            patchAttachment(item.id, (rest) => ({ ...rest, error: "upload" }));
            announce(`${item.name} didn't upload`, { priority: "polite" });
          },
        );
    };
    const retryUpload = (id: string) => {
      const item = store.get().value.attachments.find((entry) => entry.id === id);
      if (item?.error !== "upload") return;
      started.delete(id);
      patchAttachment(id, ({ error: _, ...rest }) => rest);
    };
    // Uploads follow the draft, controlled or not: each new file without an error or a result starts, and one that
    // leaves is aborted. Starting one writes its progress, which mustn't start the next ahead of it.
    let syncing = false;
    const syncUploads = () => {
      if (syncing) return;
      syncing = true;
      try {
        const { attachments } = store.get().value;
        for (const [id, controller] of running) {
          if (attachments.some((item) => item.id === id)) continue;
          running.delete(id);
          controller.abort();
          setProgress(id, undefined);
        }
        for (const id of started) if (!attachments.some((item) => item.id === id)) started.delete(id);
        for (const item of attachments) {
          if (item.error === undefined && item.uploaded === undefined && !started.has(item.id))
            startUpload(item);
        }
      } finally {
        syncing = false;
      }
    };
    context.onDestroy(store.subscribe(syncUploads));
    context.onDestroy(() => {
      for (const controller of running.values()) controller.abort();
      running.clear();
    });

    let nextAttachment = 0;
    const attach = (attachments: ComposerAttachment[], reason: FileInputValueChangeReason) => {
      if (attachments.length === 0) return;
      const { value } = store.get();
      change("value", { ...value, attachments: [...value.attachments, ...attachments] }, { reason });
    };
    const attachment = (file: File, error?: ComposerAttachment["error"]): ComposerAttachment => ({
      id: `${context.id}-attachment-${nextAttachment++}`,
      file,
      name: file.name,
      size: file.size,
      mediaType: file.type,
      ...(error ? { error } : {}),
    });

    const beginSend = (draft: ComposerDraft) => {
      noteSending(context, true);
      store.set({
        pending: true,
        uploading: draft.attachments.length > 0 || store.get().hostAttachments === "ready",
      });
      announce("Sending", { priority: "polite" });
    };
    const endSend = () => {
      noteSending(context, false);
      returningFromStop = store.get().canStop;
      store.set({ pending: false, uploading: false });
    };
    const settle = (submitted: ComposerDraft, outcome: "resolved" | "rejected") => {
      if (destroyed) return;
      endSend();
      if (outcome === "rejected") announce("Message not sent", { priority: "polite" });
      const current = store.get().value;
      const next = draftAfterSettle(current, submitted, outcome);
      if (next !== current) change("value", next, { reason: "submit" });
    };

    const history = createInputHistory<string>({
      entries: () => context.options().history,
      read: () => store.get().value.text,
      write: (text, event) =>
        change(
          "value",
          { text, tokens: tokensOf(fromText(text)), attachments: store.get().value.attachments },
          { reason: "history-key", event },
        ),
      atEdge: (direction) => {
        const length = lengthOf(editorValue());
        // The editor reports no selection until the first `selectionchange` after focus.
        if (length === 0) return true;
        const range = selection();
        if (!range || range.start !== range.end) return false;
        return direction === "up" ? range.start === 0 : range.end === length;
      },
    });

    // Send and Stop take each other's place; focus follows to whichever is shown, else the editor.
    const recovery = createFocusRecovery({
      fallback: () =>
        context.element("steer") ?? context.element("stop") ?? context.element("submit") ?? editor().element,
    });

    const intake: FileIntake = {
      accept: (files, reason, cancel) => {
        // The draft holds the files, so File Input keeps none of its own.
        cancel();
        attach(
          files.map((file) => attachment(file)),
          reason,
        );
      },
      reject: (rejected, reason) =>
        attach(
          rejected.map(({ file, reasons }) =>
            attachment(file, reasons.includes("file-type") ? "type" : "size"),
          ),
          reason,
        ),
    };
    const removeAttachment = (id: string, event?: Event) => {
      const { value, disabled } = store.get();
      if (disabled || !value.attachments.some((item) => item.id === id)) return false;
      return change(
        "value",
        { ...value, attachments: value.attachments.filter((item) => item.id !== id) },
        event ? { reason: "remove-press", event } : { reason: "imperative" },
      );
    };
    const initialText = fromText(store.get().value.text);
    let returningFromStop = false;
    let triggerChoice: TextRange | undefined;
    let triggerSubmit: TextRange | undefined;
    let hostTriggerText: string | undefined;
    let awaitingTriggerDraft:
      | { before: ComposerDraft; next: ComposerDraft; key: string | undefined }
      | undefined;

    const submitTriggerDraft = () => {
      const request = awaitingTriggerDraft;
      if (!request) return;
      const key = draftKey();
      const value = store.get().value;
      if (key === request.key && sameDraft(value, request.before)) return;
      awaitingTriggerDraft = undefined;
      if (key !== request.key || !sameDraft(value, request.next)) return;
      const target = editor();
      queueMicrotask(() => {
        if (
          !destroyed &&
          editor() === target &&
          draftKey() === request.key &&
          sameDraft(store.get().value, request.next)
        )
          submitEditor();
      });
    };
    const submitEditor = (event?: Event) => {
      if (store.get().disabled) return;
      const target = editor();
      if (target.submit) target.submit(event);
      else if (store.get().editor) {
        const form = context.element("root");
        if (form instanceof HTMLFormElement) form.requestSubmit();
      }
    };

    let writingInput = false;
    const writeEditor = (text: string) => {
      writingInput = true;
      try {
        const next = fromText(text);
        const host = store.get().editor;
        if (host) host.setValue(next);
        else tokenInput.setValue(next);
      } finally {
        writingInput = false;
      }
    };
    const readInput = (submitChoice: boolean) => {
      const segments = editorValue();
      const { value } = store.get();
      const text = toText(segments);
      if (text === value.text) return;
      const next = { ...value, text, tokens: tokensOf(segments) };
      const key = draftKey();
      if (!change("value", next, { reason: "input-change" })) {
        writeEditor(value.text);
      } else if (submitChoice) {
        awaitingTriggerDraft = { before: value, next, key };
        submitTriggerDraft();
      }
    };
    // Only a change of the draft is written: other state can change while the editor holds an edit it hasn't
    // reported yet, like the Trigger Menu closing as it writes.
    let written: ComposerDraft | undefined;
    const writeInput = () => {
      const { value } = store.get();
      if (value === written) return;
      written = value;
      if (toText(editorValue()) !== value.text) writeEditor(value.text);
    };
    let disconnect: (() => void) | undefined;
    const connectEditor = (target: TextEditorAdapter) => {
      written = undefined;
      writeInput();
      const unlisten = target.subscribe((edit) => {
        // A Token Input that moved to another composer has left this controller, though its edits still reach us.
        if (writingInput || edit.type !== "input" || editor() !== target || !target.element) return;
        const range = triggerSubmit;
        triggerSubmit = undefined;
        const expected = hostTriggerText;
        hostTriggerText = undefined;
        awaitingTriggerDraft = undefined;
        if (store.get().disabled) {
          writeEditor(store.get().value.text);
          return;
        }
        const replaced =
          range &&
          (target === tokenInput.editor || target.tokens
            ? range.start === edit.range.start && range.end === edit.range.end
            : expected !== undefined && toText(editorValue()) === expected);
        readInput(!edit.user && !!replaced);
        const query = !edit.user && category === undefined ? triggerController.getQuery() : "";
        const found = readCategory();
        if (!found || !query || matchRanges(found.label, query, "startsWith").length) return;
        const selection = target.selection();
        // The menu writes the category prefix before it enters the argument. Seed that argument afterward.
        const match = triggerController.getMatch();
        queueMicrotask(() => {
          if (
            editor() !== target ||
            !selection ||
            !match ||
            triggerController.getMatch()?.start !== match.start
          )
            return;
          const at = target.selection();
          if (at?.start === selection.start && at.end === selection.end && category === found.value) {
            if (target === tokenInput.editor) tokenInput.insert(query);
            else target.replace(at, query);
          }
        });
      });
      const unsubscribe = store.subscribe(() => {
        if (editor() !== target) return;
        submitTriggerDraft();
        writeInput();
      });
      return () => {
        triggerChoice = undefined;
        triggerSubmit = undefined;
        hostTriggerText = undefined;
        awaitingTriggerDraft = undefined;
        unlisten();
        unsubscribe();
      };
    };
    const connectInput = () => {
      if (!store.get().editor && !disconnect && tokenInput.getValue() !== undefined) {
        const unbind = connectEditor(tokenInput.editor);
        disconnect = () => {
          unbind();
          disconnect = undefined;
        };
      }
      return () => disconnect?.();
    };
    const bindHostEditor = () => {
      let current: ComposerEditor | undefined;
      let cleanup: (() => void) | undefined;
      const connect = () => {
        const host = store.get().editor;
        if (current === host) return;
        current = host;
        cleanup?.();
        cleanup = host && connectEditor(host);
      };
      let bound = true;
      const unsubscribe = store.subscribe(connect);
      queueMicrotask(() => {
        if (bound) connect();
      });
      return () => {
        bound = false;
        unsubscribe();
        cleanup?.();
      };
    };

    const fileInput = createFileInputController();
    const root = memo(
      (disabled: boolean, accept: string | undefined, maxSize: number | undefined): ComposerRootState => ({
        fileInput: {
          controller: fileInput,
          multiple: true,
          disabled,
          ...(accept === undefined ? {} : { accept }),
          ...(maxSize === undefined ? {} : { maxSize }),
          onValueChange: (_files, details) => intake.accept(details.added, details.reason, details.cancel),
          onReject: (rejected, details) => intake.reject(rejected, details.reason),
        },
      }),
    );
    const input = memo(
      (
        submitOn: ComposerState["submitOn"],
        disabled: boolean,
        redactSecrets: boolean,
        hasLengthLimit: boolean,
      ): ComposerInputState => ({
        hasLengthLimit,
        tokenInput: {
          controller: tokenInput,
          defaultValue: initialText,
          submitShortcut: submitOn === "mod-enter" ? "mod+enter" : "enter",
          disabled,
          ...(redactSecrets && { codec: redactingCodec }),
        },
      }),
    );
    const triggerController = createTriggerMenuController();
    const triggerScopes: ComposerTriggerScopes = new Map();
    let categories: { value: string; label: string }[] = [];
    // The category whose items show, by its value.
    let category: string | undefined;
    const setCategory = (next: (typeof categories)[number] | undefined) => {
      category = next?.value;
      const label = next?.label ?? null;
      if (store.get().triggerCategory !== label) store.set({ triggerCategory: label });
    };
    // Choosing a category writes `@Files ` and lists its items, so the text from the match's `@` says which: the
    // longest label it starts with, since "Files changed" starts with "Files" too.
    const readCategory = () => {
      const match = triggerController.getMatch();
      const at = editor().selection()?.end;
      const typed =
        match?.trigger === "@" && at !== undefined ? editor().textBefore(at - match.start)?.text : undefined;
      let found: (typeof categories)[number] | undefined;
      for (const each of categories) {
        if (typed?.startsWith(`@${each.label} `) && each.label.length > (found?.label.length ?? -1))
          found = each;
      }
      setCategory(found);
      return found;
    };
    const triggerRow = (value: string, label?: string) => {
      const trigger = triggerController.getMatch()?.trigger ?? "";
      const entry = triggerScopes.get(category === undefined ? trigger : `@${category}`)?.get(value);
      if (label === undefined || entry?.label === label) return entry;
      // Web can draw the parent list before the editor reports that it left the category.
      const parent = triggerScopes.get(trigger)?.get(value);
      return parent?.label === label ? parent : undefined;
    };
    let triggerOpen = false;
    const onTriggerOpen = (open: boolean) => {
      triggerOpen = open;
      if (!open) setCategory(undefined);
    };
    const onTriggerSelect = (value: string, details: TriggerMenuSelectDetails) => {
      const { mentions, commands, triggers } = context.options();
      if ((details.trigger === "@" && mentions) || (details.trigger === "/" && commands)) return;
      const trigger = triggers?.find(({ char }) => char === details.trigger);
      const item = trigger?.items.find((item) => item.value === value);
      if (!item || !trigger?.onPick) return;
      const action = trigger.onPick(item);
      if (action === undefined) details.preventDefault();
      const event = details.event;
      if (action === "submit" && !(event && "key" in event && event.key === "Tab")) {
        const match = details.match;
        triggerChoice = match;
        queueMicrotask(() => {
          if (triggerChoice === match) triggerChoice = undefined;
          if (triggerSubmit === match) {
            triggerSubmit = undefined;
            hostTriggerText = undefined;
          }
        });
      }
    };
    const insertCustom: NonNullable<TriggerDefinition["insert"]> = (item, { match }) => {
      // UI SDK calls the rule's insert only if no listener canceled or replaced the default.
      if (triggerChoice === match) {
        triggerSubmit = match;
        const host = store.get().editor;
        if (host && !host.tokens) {
          const before = toLabel(host.getValue());
          hostTriggerText = before.slice(0, match.start) + item.label + before.slice(match.end);
        }
      }
      return {
        type: "mention",
        value: String(item.value),
        label: item.label,
        data: { trigger: match.trigger },
      };
    };
    const triggerMenu = memo(
      (
        mentions: ComposerState["mentions"],
        commands: ComposerState["commands"],
        triggers: ComposerState["triggers"],
        host: ComposerState["editor"],
      ): ComposerTriggerMenuState => {
        categories = (mentions ?? []).flatMap((mention) =>
          "items" in mention ? [{ value: mention.value, label: mention.label }] : [],
        );
        return {
          triggers: composerTriggers(mentions, commands, triggerScopes, triggers, insertCustom),
          controller: triggerController,
          ...(host && {
            editor: {
              get element() {
                return host.element;
              },
              get tokens() {
                return host.tokens ?? false;
              },
              textBefore: (length) => host.textBefore(length),
              selection: () => host.selection(),
              rectAt: (offset) => host.rectAt(offset),
              replace: (range, content, options) => host.replace(range, content, options),
              subscribe: (listener) => host.subscribe(listener),
              composing: () => host.composing(),
              submit: submitEditor,
            },
          }),
          onOpenChange: onTriggerOpen,
          onSelect: onTriggerSelect,
        };
      },
    );
    const triggerEvents: Record<string, ComposedHandler> = {
      openchange: (detail) => onTriggerOpen((detail as { value: boolean }).value),
      itemselect: (detail, event) => {
        if ((event.target as Element).localName !== "ui-trigger-menu") return;
        const selection = detail as TriggerMenuSelectDetails & { value: string };
        onTriggerSelect(selection.value, { ...selection, preventDefault: () => event.preventDefault() });
      },
    };
    // Out of a category, back to every mention: `@Files query` becomes `@` again.
    const triggerBack = () => {
      const match = triggerController.getMatch();
      const at = editor().selection()?.end;
      if (!match || at === undefined) return;
      // An edit of ours starts no match, so the controller opens on the trigger it leaves.
      editor().replace({ start: match.start, end: at }, match.trigger);
      void triggerController.open({ trigger: match.trigger });
    };
    const focusEditor = () => editor().element;
    const triggerDriver: ComposerTriggerDriver = {
      open: (trigger, query) => {
        // Written at the caret (focusing the editor without one), then opened on the match it starts.
        triggerController.insert(trigger + query);
        void triggerController.open({ trigger });
      },
      isOpen: () => triggerController.isOpen(),
      items: () => {
        const scope = category === undefined ? (triggerController.getMatch()?.trigger ?? "") : `@${category}`;
        return [...(triggerScopes.get(scope)?.values() ?? [])].map(({ value, label }) => ({ value, label }));
      },
      choose: (value) => triggerController.choose(value),
    };
    const attachments = memo(
      (
        items: ComposerAttachment[],
        uploads: ComposerState["uploads"],
        motion: MotionMode,
        disabled: boolean,
        canUpload: boolean,
      ): ComposerAttachmentsState => ({
        items: items.map((item) => {
          const progress = uploads[item.id];
          return progress === undefined ? item : { ...item, progress };
        }),
        motion,
        focusFallback: focusEditor,
        ...(!disabled && { onRemove: (id, details) => void removeAttachment(id, details.event) }),
        ...(!disabled && canUpload && { onRetry: (id) => retryUpload(id) }),
      }),
    );
    const hostAttachments = memo(
      (
        own: ComposerAttachmentsState,
        items: readonly AttachmentItem[],
        onRemove: ComposerAttachmentsProps["onRemove"],
        onRetry: ComposerAttachmentsProps["onRetry"],
        disabled: boolean,
      ): ComposerAttachmentsState => {
        const mixed = own.items.length > 0;
        const hostItems = disabled ? items.map(({ onOpen: _onOpen, ...item }) => item) : items;
        return {
          items: mixed
            ? [
                ...own.items.map((item) => (own.onRetry ? item : { ...item, retryable: false })),
                ...hostItems.map((item) => ({
                  ...item,
                  removable: !!onRemove && item.removable !== false,
                  retryable: !!onRetry && item.retryable !== false,
                })),
              ]
            : hostItems,
          motion: own.motion,
          focusFallback: own.focusFallback,
          ...((own.onRemove && mixed) || onRemove
            ? {
                onRemove: (id, details) =>
                  (items.some((item) => item.id === id) ? onRemove : own.onRemove)?.(id, details),
              }
            : {}),
          ...((own.onRetry && mixed) || onRetry
            ? {
                onRetry: (id, details) =>
                  (items.some((item) => item.id === id) ? onRetry : own.onRetry)?.(id, details),
              }
            : {}),
        };
      },
    );

    // The draft as restored; any other draft means it was edited.
    let restoredDraft: ComposerDraft | undefined;
    // The key the draft on screen belongs to: text kept through a `draftKey` change stays its old conversation's.
    let owner: string | undefined;
    // A storage that arrives late (a web property, a React host's new object) restores only before this.
    let touched = false;
    const storageOf = (): ValueStorage | undefined => {
      const { draftStorage, value } = context.options();
      return value === undefined ? draftStorage : undefined;
    };
    const restore = () => {
      const { draftKey } = context.options();
      if (!draftEmpty(store.get().value)) return;
      owner = draftKey;
      const storage = storageOf();
      if (draftKey === undefined || !storage) return;
      const text = readSavedDraft(storage, draftKey);
      if (text === undefined) return;
      // Tokens are part of the codec text, so they come back from it.
      const draft = { text, tokens: tokensOf(fromText(text)), attachments: [] };
      if (!change("value", draft, { reason: "restore" })) return;
      touched = true;
      restoredDraft = store.get().value;
      store.set({ restored: true });
      announce("Draft restored", { priority: "polite" });
    };
    let bound = false;
    let { draftKey: lastKey, draftStorage: lastStorage } = context.options();
    context.onOptions(({ draftKey, draftStorage }) => {
      const keyChanged = draftKey !== lastKey;
      const storageArrived = draftStorage !== lastStorage && !touched;
      lastKey = draftKey;
      lastStorage = draftStorage;
      if (keyChanged) {
        restoredDraft = undefined;
        if (store.get().restored) store.set({ restored: false });
        focusOpened?.();
      }
      if (bound && (keyChanged || storageArrived)) restore();
    });
    // Set while the root is in the page: focuses the prompt as a conversation opens, after its draft is restored.
    let focusOpened: (() => void) | undefined;
    const bindPageFocus = (el: HTMLElement) => {
      let bound = true;
      focusOpened = () =>
        queueMicrotask(() => {
          const { focusOnOpen } = context.options();
          if (!bound || !focusOnOpen || store.get().disabled) return;
          if (isElsewhere(focusedIn(el.ownerDocument), el)) return;
          focusAt("end");
        });
      focusOpened();
      const stopPaste = listenForPagePaste(el, (event) => {
        const { focusOnPaste, disabled, value, redactSecrets } = store.get();
        if (!focusOnPaste || disabled) return;
        event.preventDefault();
        const text = event.clipboardData?.getData("text/plain") ?? "";
        // Text goes at the end, escaped as the editor writes it; files go through File Input's checks.
        if (text) {
          const joined = toText([...fromText(value.text), ...(redactSecrets ? scanPaste(text) : [text])]);
          change(
            "value",
            { ...value, text: joined, tokens: tokensOf(fromText(joined)) },
            redactSecrets ? { reason: "paste" } : { reason: "paste", event },
          );
        }
        const files = event.clipboardData?.files;
        if (files?.length) fileInput.addFiles(files, { reason: "paste", event });
        focusAt("end");
      });
      return () => {
        bound = false;
        focusOpened = undefined;
        stopPaste();
      };
    };
    const bindDraft = () => {
      bound = true;
      owner = context.options().draftKey;
      restore();
      let last = store.get().value;
      const unsubscribe = store.subscribe(() => {
        const { value, restored } = store.get();
        if (value === last) return;
        last = value;
        touched = true;
        if (restored && value !== restoredDraft) store.set({ restored: false });
        const storage = storageOf();
        if (storage && owner !== undefined) saveDraft(storage, owner, value);
        // Once the old conversation's text is sent or cleared, the current key's draft comes back.
        if (draftEmpty(value) && owner !== context.options().draftKey) restore();
      });
      return () => {
        bound = false;
        unsubscribe();
      };
    };
    const discardRecovery = createFocusRecovery({ fallback: focusEditor });

    const stashes = new Map<string | undefined, ComposerDraft>();
    type HeldDraft = { draft: ComposerDraft; item: HeldMessage["item"]; armed: boolean; sending: boolean };
    const holds = new Map<string | undefined, HeldDraft>();
    const draftKey = () => context.options().draftKey;
    const ownsDraft = () => !bound || context.options().value !== undefined || owner === draftKey();
    const parkChange = createChange({
      ...context,
      options: () => {
        const options = context.options();
        const key = options.draftKey;
        const controlled = options.value !== undefined;
        return Object.create(options, {
          onValueChange: {
            value: (value: ComposerDraft, details: ChangeDetails<ComposerValueChangeReason>) => {
              options.onValueChange?.(value, details);
              if (draftKey() !== key || controlled !== (context.options().value !== undefined))
                details.cancel();
            },
          },
        });
      },
    });
    let parkedChange:
      | {
          key: string | undefined;
          before: ComposerDraft;
          next: ComposerDraft;
          commit: () => void;
          held?: HeldDraft;
        }
      | undefined;
    const confirmParkedChange = () => {
      if (!parkedChange) return;
      const { key, before, next, commit } = parkedChange;
      const value = context.options().value;
      if (key !== draftKey() || !value) {
        parkedChange = undefined;
      } else if (sameDraft(value, next)) {
        parkedChange = undefined;
        commit();
      } else if (!sameDraft(value, before)) {
        parkedChange = undefined;
      }
    };
    const park = (
      next: ComposerDraft,
      details: { reason: ComposerValueChangeReason; event?: Event; source?: ChangeSource },
      commit: () => void,
      held?: HeldDraft,
    ) => {
      if (parkedChange) return false;
      const key = draftKey();
      const before = context.options().value;
      if (!parkChange("value", next, details) || key !== draftKey()) return false;
      if (before) {
        parkedChange = { key, before, next, commit, ...(held && { held }) };
        confirmParkedChange();
        if (held) updateHeld();
      } else {
        if (store.get().value !== next) return false;
        commit();
      }
      return true;
    };
    const stash = (restore: boolean, event?: Event) => {
      const state = store.get();
      const key = draftKey();
      if (!canStashDraft(state) || !ownsDraft()) return false;
      const parked = stashes.get(key);
      if (restore ? !parked || !draftEmpty(state.value) : !!parked || draftEmpty(state.value)) return false;
      const next = restore && parked ? parked : emptyDraft();
      return park(next, { reason: restore ? "unstash" : "stash", ...(event && { event }) }, () => {
        if (restore) stashes.delete(key);
        else stashes.set(key, state.value);
        store.set({ stashed: !restore });
        focusAt("end");
        announce(restore ? "Stashed draft restored" : "Draft stashed", { priority: "polite" });
      });
    };

    let showHeld: Parameters<BindHeldQueue>[0] | undefined;
    let view: HeldMessage | undefined;
    let nextHeldId = 0;
    const removeHeld = (record: HeldDraft) => {
      if (
        holds.get(draftKey()) !== record ||
        record.sending ||
        parkedChange?.held === record ||
        store.get().disabled
      )
        return false;
      holds.delete(draftKey());
      updateHeld();
      return true;
    };
    const editHeld = (record: HeldDraft, source: ChangeSource) => {
      const state = store.get();
      if (
        holds.get(draftKey()) !== record ||
        record.sending ||
        !canHold(state) ||
        state.disabled ||
        !ownsDraft() ||
        !draftEmpty(state.value)
      )
        return false;
      return park(
        record.draft,
        { reason: "queue-edit", source },
        () => {
          if (holds.get(draftKey()) === record) holds.delete(draftKey());
          updateHeld();
          focusAt("end");
        },
        record,
      );
    };
    const sendHeld = (record: HeldDraft) => {
      const { onSubmit } = context.options();
      const state = store.get();
      const { running, pending, steerPending, disabled } = state;
      const key = draftKey();
      if (
        holds.get(key) !== record ||
        record.sending ||
        parkedChange?.held === record ||
        running ||
        pending ||
        steerPending ||
        disabled ||
        !canHold(state) ||
        !onSubmit
      )
        return false;
      record.armed = false;
      record.sending = true;
      updateHeld();
      const settleHeld = (sent: boolean) => {
        if (destroyed) return;
        if (sent) holds.delete(key);
        else record.sending = false;
        endSend();
        updateHeld();
        if (key === draftKey())
          announce(sent ? "Queued message sent" : "Queued message not sent", { priority: "polite" });
      };
      try {
        const submission = onSubmit(record.draft);
        if (isThenable(submission)) {
          beginSend(record.draft);
          submission.then(
            () => settleHeld(true),
            () => settleHeld(false),
          );
        } else settleHeld(true);
      } catch {
        settleHeld(false);
      }
      return true;
    };
    const heldItem = memo((item: HeldDraft["item"], description: string) => ({ ...item, description }));
    const heldView = memo(
      (
        record: HeldDraft,
        item: HeldDraft["item"],
        canSend: boolean,
        canEdit: boolean,
        canRemove: boolean,
      ): HeldMessage => ({
        item,
        ...(canRemove && { remove: () => removeHeld(record) }),
        ...(canEdit && { edit: (source: ChangeSource) => editHeld(record, source) }),
        ...(canSend && { send: () => sendHeld(record) }),
      }),
    );
    const updateHeld = () => {
      const state = store.get();
      const record = holds.get(draftKey());
      const actionable = !!record && !record.sending && parkedChange?.held !== record && !state.disabled;
      const canSend = actionable && canHold(state) && !state.running && !state.pending && !state.steerPending;
      const next =
        record &&
        heldView(
          record,
          heldItem(
            record.item,
            record.sending ? "Sending" : record.armed ? "After this turn" : "Send when ready",
          ),
          canSend,
          actionable && canHold(state) && ownsDraft() && draftEmpty(state.value),
          actionable,
        );
      if (next !== view) {
        view = next;
        showHeld?.(next);
      }
      if (state.held !== !!record) store.set({ held: !!record });
      if (canSend && record.armed)
        queueMicrotask(() => {
          if (!destroyed && record.armed && showHeld) sendHeld(record);
        });
    };
    context.onDestroy(store.subscribe(updateHeld));
    const attachmentParts = new Set<HTMLElement>();
    const syncHostAttachments = () => {
      let hostAttachments: ComposerState["hostAttachments"];
      for (const part of attachmentParts) {
        const status = part.getAttribute("data-host-attachments");
        if (status === "blocked") {
          hostAttachments = status;
          break;
        }
        if (status === "ready") hostAttachments = status;
      }
      if (hostAttachments !== store.get().hostAttachments) store.set({ hostAttachments });
    };
    let parkingKey = draftKey();
    context.onOptions(() => {
      const key = draftKey();
      confirmParkedChange();
      if (parkingKey !== key) {
        awaitingTriggerDraft = undefined;
        const record = holds.get(parkingKey);
        if (record) record.armed = false;
        parkingKey = key;
      }
      store.set({ stashed: stashes.has(key) });
      updateHeld();
    });

    const submit = () => {
      syncHostAttachments();
      const { onSubmit } = context.options();
      const state = store.get();
      const { value, pending, steerPending, running, disabled } = state;
      if (disabled || pending || steerPending || !onSubmit || !sendable(state)) return;
      if (running) {
        if (!canHold(state) || state.held || !ownsDraft()) return;
        const key = draftKey();
        const title = fromText(value.text)
          .map((part) => (typeof part === "string" ? part : part.label))
          .join("")
          .trim();
        park(emptyDraft(), { reason: "hold" }, () => {
          holds.set(key, {
            draft: value,
            item: { id: `held-${++nextHeldId}`, title: title || "Attachments", status: "pending" },
            armed: true,
            sending: false,
          });
          history.reset();
          updateHeld();
          announce(WORDS.queued, { priority: "polite" });
        });
        return;
      }
      if (canHold(state) && state.held) return;
      parkedChange = undefined;
      history.reset();
      const submission = onSubmit(value);
      if (!isThenable(submission)) return settle(value, "resolved");
      beginSend(value);
      submission.then(
        () => settle(value, "resolved"),
        () => settle(value, "rejected"),
      );
    };

    // A resolved send clears what it sent and keeps what was typed after it, past a space or a line break; a draft
    // edited in any other way stays whole, as the submit contract keeps it.
    const afterSend = (current: ComposerDraft, sent: ComposerDraft): ComposerDraft => {
      const rest =
        sent.text && current.text.startsWith(sent.text) ? current.text.slice(sent.text.length) : undefined;
      const text = rest !== undefined && (rest === "" || /^\s/.test(rest)) ? rest.trimStart() : current.text;
      const sentIds = new Set(sent.attachments.map((item) => item.id));
      const attachments = current.attachments.filter((item) => !sentIds.has(item.id));
      if (text === current.text && attachments.length === current.attachments.length) return current;
      return { text, tokens: tokensOf(fromText(text)), attachments };
    };
    const steering = createPendingAction(context, { state: "steerPending" });
    const canSend = () => {
      syncHostAttachments();
      const { canSteer, disabled, pending, steerPending } = store.get();
      return canSteer && !disabled && !pending && !steerPending && sendable(store.get());
    };
    const SENT: Record<ComposerSteerMode, string> = {
      steer: WORDS.steerSent,
      queue: WORDS.queued,
      "stop-and-send": WORDS.stoppedAndSent,
    };
    const runSteer = (
      mode: ComposerSteerMode,
      event: Event | undefined,
      reason: ComposerSteerDetails["reason"],
    ) => {
      const { onSteer } = context.options();
      if (!onSteer || !canSend() || !offers(store.get(), mode)) return;
      const sent = store.get().value;
      const details: ComposerSteerDetails = {
        mode,
        reason,
        ...(event && { event }),
        source: actionSource(event, reason),
      };
      history.reset();
      void steering
        .run(() => onSteer(sent, details))
        ?.then((outcome) => {
          if (outcome === "stale") return;
          if (outcome === "failed") return announce("Message not sent", { priority: "polite" });
          announce(SENT[mode], { priority: "polite" });
          const current = store.get().value;
          const next = afterSend(current, sent);
          if (next !== current) change("value", next, { reason: "submit" });
        });
    };
    const offered = (mode: ComposerSteerMode) =>
      canSend() && offers(store.get(), mode)
        ? (event?: Event) => runSteer(mode, event, event ? "send-press" : "imperative")
        : undefined;
    const otherMode = (state: ComposerState) => {
      const other = state.steerMode === "steer" ? "queue" : "steer";
      return offers(state, other) ? other : undefined;
    };

    const sendMenu = createMenuController();
    const onSendMenuOpenChange = (open: boolean) => store.set({ sendMenuOpen: open });
    const onSendAction = (value: string, { event }: MenuActionDetails) => {
      if (value === "steer" || value === "queue" || value === "stop-and-send")
        runSteer(value, event, "item-press");
    };
    const ROWS: Record<ComposerSteerMode, Pick<ComposerSendItem, "label" | "description">> = {
      steer: { label: WORDS.steerNow, description: WORDS.steerHint },
      queue: { label: WORDS.queueForLater, description: WORDS.queueHint },
      "stop-and-send": { label: WORDS.stopAndSend, description: WORDS.stopAndSendHint },
    };
    const sendMenuState = memo(
      (
        mode: ComposerState["steerMode"],
        steerModes: ComposerState["steerModes"],
        stopAndSend: boolean,
        keys: ComposerKeys | null,
        open: boolean,
      ): ComposerSendMenuState => {
        const modes: ComposerSteerMode[] = [
          ...steerModes,
          ...(stopAndSend ? (["stop-and-send"] as const) : []),
        ];
        return {
          controller: sendMenu,
          open,
          onOpenChange: onSendMenuOpenChange,
          onAction: onSendAction,
          items: modes.map((value) => ({
            value,
            ...ROWS[value],
            shortcut: keys?.[value].label ?? "",
            checked: value === mode,
          })),
        };
      },
    );
    const steerState = memo(
      (mode: ComposerState["steerMode"]): ComposerSteerState => ({
        label: mode === "steer" ? WORDS.steer : "Queue",
      }),
    );
    const sendMenuTriggerState = memo(
      (disabled: boolean): ComposerSendMenuTriggerState => ({ "aria-label": WORDS.moreWaysToSend, disabled }),
    );
    const sendMenuEvents: Record<string, ComposedHandler> = {
      openchange: (detail, event) => {
        if ((event.target as Element).localName === "ui-menu")
          onSendMenuOpenChange((detail as { value: boolean }).value);
      },
      action: (detail, event) => {
        if ((event.target as Element).localName !== "ui-menu") return;
        const { value, ...details } = detail as { value: string } & MenuActionDetails;
        onSendAction(value, details);
      },
    };
    // Send comes back from Stop once the turn ends, and the menu closes once Send leaves.
    let { running: wasRunning } = store.get();
    context.onOptions((options) => {
      const { running, canStop, keys } = store.get();
      if (wasRunning && !running && canStop) returningFromStop = true;
      wasRunning = running;
      // From the options: React's store takes them only after this runs, so a mode that just changed would be stale.
      const { submitOn, steerMode, holdSend } = presentation(options);
      if (keys) store.set({ keys: keysOf(submitOn, holdSend ? "queue" : steerMode, options.sendShortcuts) });
    });
    context.onDestroy(
      store.subscribe(() => {
        const state = store.get();
        if (state.sendMenuOpen && !showsSend(state)) sendMenu.close();
      }),
    );

    const sendKeydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isComposing(event) || store.get().disabled) return false;
      const { canSteer, value, disabled, suggestion } = store.get();
      if (matchesShortcut(event, "Tab")) {
        if (disabled || triggerOpen || !suggestion || value.text !== "") return false;
        const text = toText([suggestion]);
        if (!change("value", { ...value, text, tokens: [] }, { reason: "suggestion", event })) return false;
        event.preventDefault();
        return true;
      }
      if (matchesShortcut(event, TAKE_BACK_SHORTCUT)) {
        const root = context.element("root");
        if (
          disabled ||
          !root ||
          isSubmittable(value) ||
          store.get().hostAttachments ||
          !takeBackText(root, "keyboard")
        )
          return false;
        event.preventDefault();
        return true;
      }
      if (triggerOpen) return false;
      const state = store.get();
      const overrides = context.options().sendShortcuts;
      if (!canSteer) {
        const shortcut = sendOverride(overrides?.queue, state.submitOn);
        if (!state.running || !canHold(state) || !shortcut || !matchesShortcut(event, shortcut)) return false;
        event.preventDefault();
        submitEditor();
        return true;
      }
      const other = otherMode(state);
      const mode = (["stop-and-send", other, state.steerMode] as const).find((mode) => {
        if (!mode || !offers(state, mode)) return false;
        const shortcut = sendOverride(overrides?.[mode], state.submitOn);
        if (shortcut) return matchesShortcut(event, shortcut);
        if (mode === "stop-and-send") return matchesShortcut(event, "shift+mod+Enter");
        return (
          mode === other &&
          (matchesShortcut(event, "alt+Enter") ||
            (state.submitOn === "enter" && matchesShortcut(event, "mod+Enter")))
        );
      });
      if (!mode) return false;
      // Never a new line while a turn runs, even when there's nothing to send.
      event.preventDefault();
      runSteer(mode, event, "send-key");
      return true;
    };

    return {
      getValue: () => store.get().value,
      insertText: (text, at = "caret") => {
        const target = editor();
        if (!text || store.get().disabled || !target.element || target.composing()) return;
        if (!store.get().editor) tokenInput.insert(text, { at });
        else {
          const end = lengthOf(editorValue());
          target.replace((at === "caret" && selection()) || { start: end, end }, text);
        }
      },
      focusEditor: (at = "end") => focusAt(at),
      getSelection: () => (editor().element ? selection() : undefined),
      bindHostEditor: () => {
        const { submitOn, steerMode, holdSend } = store.get();
        store.set({
          keys: keysOf(submitOn, holdSend ? "queue" : steerMode, context.options().sendShortcuts),
        });
        return bindHostEditor();
      },
      hostKeydown: (event) => {
        const host = store.get().editor;
        if (
          !host?.element ||
          !event.composedPath().includes(host.element) ||
          store.get().disabled ||
          host.composing() ||
          isComposing(event) ||
          event.defaultPrevented ||
          triggerOpen
        )
          return;
        if (sendKeydown(event) || history.keydown(event) || event.defaultPrevented) return;
        if (matchesShortcut(event, store.get().submitOn === "mod-enter" ? "mod+Enter" : "Enter")) {
          event.preventDefault();
          submitEditor();
        }
      },
      setValue,
      appendText,
      triggerBack,
      triggerRow,
      triggerEvents,
      insertToken: ({ kind, value, label }) => tokenInput.insert({ type: kind, value, label }) === true,
      removeAttachment,
      submit,
      get stop() {
        const { pending, running } = store.get();
        const { onStop } = context.options();
        return (pending || running) && onStop ? () => onStop() : undefined;
      },
      get steer() {
        return offered("steer");
      },
      get queue() {
        return offered("queue");
      },
      get stopAndSend() {
        return offered("stop-and-send");
      },
      sendDraft: (event) => {
        const { canSteer, steerMode } = store.get();
        if (!canSteer) return submit();
        runSteer(steerMode, event, event?.type === "submit" ? "send-key" : "send-press");
      },
      sendKeydown,
      sendMenu,
      sendMenuEvents,
      ownsDraft,
      bindHeldQueue: (show) => {
        showHeld = show;
        store.set({ holdReady: true });
        show(view);
        return () => {
          if (showHeld !== show) return;
          showHeld = undefined;
          store.set({ holdReady: false });
        };
      },
      get stashDraft() {
        const state = store.get();
        return canStashDraft(state) && !state.stashed && !draftEmpty(state.value) && ownsDraft()
          ? (event?: Event) => stash(false, event)
          : undefined;
      },
      get restoreStash() {
        const state = store.get();
        return canStashDraft(state) && state.stashed && draftEmpty(state.value) && ownsDraft()
          ? (event?: Event) => stash(true, event)
          : undefined;
      },
      get discardDraft() {
        const { restored, disabled } = store.get();
        if (!restored || disabled) return undefined;
        // Saving an empty draft removes it from storage.
        return (event?: Event) =>
          void change(
            "value",
            emptyDraft(),
            event ? { reason: "discard-press", event } : { reason: "imperative" },
          );
      },
      bindDraft,
      bindPageFocus,
      tokenInput,
      triggerDriver,
      intake,
      connectInput,
      history,
      recovery,
      discardRecovery,
      enterSubmit: (el) => {
        if (!returningFromStop) return;
        returningFromStop = false;
        void enter(el, "pop", { motion: store.get().motion });
      },
      bindHeight: (el) => {
        let observer: ResizeObserver | undefined;
        let bound = true;
        let editorHeight = 0;
        const watch = () => {
          const editor = tokenInput.editor.element;
          if (!bound || observer || !editor) return;
          observer = new ResizeObserver(([entry]) => {
            const now = entry?.borderBoxSize[0]?.blockSize ?? 0;
            const change = now - editorHeight;
            const shown = editorHeight > 0 && now > 0;
            editorHeight = now;
            // The part was its height now less the editor's change; an editor that starts or stops rendering, as
            // the composer is hidden or shown, changed no line.
            if (change !== 0 && shown)
              void resize(el, el.getBoundingClientRect().height - change, { motion: store.get().motion });
          });
          observer.observe(editor);
        };
        watch();
        // The Token Input attaches its editor after this part binds on Web Components and in Vue.
        queueMicrotask(watch);
        return () => {
          bound = false;
          observer?.disconnect();
        };
      },
      bindControls: (el, count) => {
        // Each control keeps the width it last had in the row, by its index, so one in "More controls" knows when it
        // fits again; it mounts anew as it moves.
        const widths = new Map<number, number>();
        const controls = () =>
          Array.from(el.children)
            .filter(
              (child): child is HTMLElement =>
                child instanceof HTMLElement && child.hasAttribute("data-composer-control"),
            )
            .map((control) => {
              const { display } = getComputedStyle(control);
              return {
                index: Number(control.dataset.composerControl),
                boxes:
                  display === "contents"
                    ? composerControlBoxes(control)
                    : display === "none"
                      ? []
                      : [control],
              };
            });
        const fit = () => {
          const gap = Number.parseFloat(getComputedStyle(el).columnGap) || 0;
          for (const { index, boxes } of controls()) {
            widths.set(
              index,
              boxes.reduce((width, box) => width + box.getBoundingClientRect().width, 0) +
                Math.max(0, boxes.length - 1) * gap,
            );
          }
          const total = count();
          const { width, height } = el.getBoundingClientRect();
          // A control that has never been in the row goes there once, so it's measured.
          const unmeasured = Array.from({ length: total }, (_, index) => index).some(
            (index) => !widths.has(index),
          );
          const fits = unmeasured
            ? total
            : fitChips(
                Array.from({ length: total }, (_, index) => widths.get(index)),
                width,
                gap,
                // "More controls" is as wide as the row is tall.
                height,
              );
          const controlsFit = fits >= total ? null : fits;
          if (store.get().controlsFit === controlsFit) return;
          store.set({ controlsFit });
          // A framework that renders at once has moved some controls into the hidden popover, where they'd report a
          // width of 0 before this frame paints.
          release();
        };
        const boxes = () => controls().flatMap((control) => control.boxes);
        const resizes = new ResizeObserver(fit);
        const watched = new Set<Element>();
        const release = () => {
          const shown = new Set<Element>(boxes());
          for (const control of watched) {
            if (shown.has(control)) continue;
            resizes.unobserve(control);
            watched.delete(control);
          }
        };
        // Watched as they arrive rather than in `fit`, where a first notification would loop the observer.
        const watch = () => {
          release();
          for (const control of boxes()) {
            if (watched.has(control)) continue;
            resizes.observe(control);
            watched.add(control);
          }
        };
        resizes.observe(el);
        watch();
        const arrivals = new MutationObserver((records) => {
          if (
            records.every(
              ({ target }) => target instanceof Element && !!target.closest("[data-composer-controls-menu]"),
            )
          )
            return;
          watch();
          fit();
        });
        arrivals.observe(el, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["class", "style", "hidden", "data-composer-control"],
        });
        return () => {
          resizes.disconnect();
          arrivals.disconnect();
        };
      },
      bindAttachments: (el) => {
        const motion = () => ({ motion: store.get().motion });
        const hasAttachments = () =>
          el.hasAttribute("data-host-attachments") || store.get().value.attachments.length > 0;
        const observer = new MutationObserver(syncHostAttachments);
        attachmentParts.add(el);
        observer.observe(el, { attributes: true, attributeFilter: ["data-host-attachments"] });
        syncHostAttachments();
        let filled = hasAttachments();
        let frame = 0;
        const unsubscribe = store.subscribe(() => {
          if (filled === hasAttachments()) return;
          filled = !filled;
          cancelAnimationFrame(frame);
          if (filled) {
            if (store.get().attachmentsClosing) store.set({ attachmentsClosing: false });
            // By the next frame the first chip has rendered and filled in, so it measures; it plays before that
            // frame paints.
            frame = requestAnimationFrame(() => void enter(el, "expand", motion()));
            return;
          }
          store.set({ attachmentsClosing: true });
          exit(el, "expand", motion()).then(
            () => store.set({ attachmentsClosing: false }),
            // A chip arrived during the collapse.
            () => {},
          );
        });
        return () => {
          observer.disconnect();
          cancelAnimationFrame(frame);
          unsubscribe();
          attachmentParts.delete(el);
          syncHostAttachments();
          cancel(el);
          if (store.get().attachmentsClosing) store.set({ attachmentsClosing: false });
        };
      },
      partState: {
        root: (state) => root(state.disabled, state.accept, state.maxSize),
        input: (state) =>
          input(state.submitOn, state.disabled, state.redactSecrets, state.maxLength !== undefined),
        triggerMenu: (state) => triggerMenu(state.mentions, state.commands, state.triggers, state.editor),
        attachments: (state, props) => {
          const own = attachments(
            state.value.attachments,
            state.uploads,
            state.motion,
            state.disabled,
            state.canUpload,
          );
          if (!props?.items?.length) return own;
          return hostAttachments(
            own,
            props.items,
            state.disabled ? undefined : props.onRemove,
            state.disabled ? undefined : props.onRetry,
            state.disabled,
          );
        },
        steer: (state) => steerState(state.canSteer ? state.steerMode : "queue"),
        sendMenu: (state) =>
          sendMenuState(state.steerMode, state.steerModes, state.stopAndSend, state.keys, state.sendMenuOpen),
        sendMenuTrigger: (state) =>
          sendMenuTriggerState(state.disabled || state.pending || state.steerPending),
      },
    };
  },
  slots: (slot) => ({
    root: slot<BaseSlotProps, ComposerRootState>({
      role: "form",
      attrs: (state) => ({
        "data-pending": state.pending ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
        "data-motion": state.motion,
        "aria-busy": state.pending ? "true" : undefined,
        // UI SDK marks a whole component, so every composer action asks the person while it's on.
        "data-agent-confirm": state.agentConfirm ? "Writes and sends a message as you" : undefined,
      }),
      state: (state, { api }) => api.partState.root(state),
      on: {
        keydown: (event, { api }) => api.hostKeydown(event as KeyboardEvent),
        submit: (event, { api }) => {
          event.preventDefault();
          api.sendDraft(event);
        },
      },
      bind: (el, { api, store }) => {
        const unbindGrid = warnUnplacedChildren(el);
        const stopForwarding = forwardFileInputEvents(el, api.intake);
        const unbindDraft = api.bindDraft();
        const unbindFocus = api.bindPageFocus(el);
        const unbindEditor = api.bindHostEditor();
        const canTakeBack = () =>
          !store.get().disabled && !hasContent(store.get()) && !store.get().hostAttachments;
        const text = bindTextTarget(
          el,
          api.appendText,
          () => store.get().running,
          () => !store.get().disabled,
          canTakeBack,
          api.bindHeldQueue,
        );
        const unregisterDriver = registerTestDriver(el, "composer-triggers", api.triggerDriver);
        let { running, held } = store.get();
        let takeBack = canTakeBack();
        const unsubscribe = store.subscribe(() => {
          const nextTakeBack = canTakeBack();
          const current = store.get();
          if (current.running === running && current.held === held && takeBack === nextTakeBack) return;
          ({ running, held } = current);
          takeBack = nextTakeBack;
          text.update();
        });
        return () => {
          unbindGrid?.();
          stopForwarding();
          unbindDraft();
          unbindFocus();
          unbindEditor();
          unsubscribe();
          text.cleanup();
          unregisterDriver();
        };
      },
    }),
    // Wraps the Token Input and hears its keys bubble for ArrowUp history, as the skill's "wrap ours" seam does.
    input: slot<BaseSlotProps, ComposerInputState>({
      attrs: (state) => ({
        "data-pending": state.pending ? "" : undefined,
        "data-length-limit": state.maxLength !== undefined ? "" : undefined,
        "data-suggestion": !state.disabled && state.value.text === "" ? state.suggestion : undefined,
      }),
      state: (state, { api }) => api.partState.input(state),
      on: {
        focusin: (_, { store }) => {
          const { suggestion, disabled, value } = store.get();
          if (suggestion && !disabled && value.text === "")
            announce(`Suggestion: ${suggestion}. Press Tab to insert.`, { priority: "polite" });
        },
        keydown: (event, { api }) => {
          const press = event as KeyboardEvent;
          if (!api.sendKeydown(press) && !press.defaultPrevented) api.history.keydown(press);
        },
      },
      bind: (el, { api }) => {
        // Vue binds a part before the Token Input nested in it attaches the controller, so try again a microtask later.
        let bound = true;
        const disconnect = api.connectInput();
        queueMicrotask(() => {
          if (bound) api.connectInput();
        });
        const unbindHeight = api.bindHeight(el);
        return () => {
          bound = false;
          disconnect();
          unbindHeight();
        };
      },
    }),
    "length-alert": slot({
      role: "alert",
      bind: (el, { store }) => {
        const update = () => {
          const state = store.get();
          const text = exceedsLength(state) ? `Prompt exceeds the ${state.maxLength}-character limit.` : "";
          if (el.textContent !== text) el.textContent = text;
        };
        update();
        return store.subscribe(update);
      },
    }),
    "trigger-menu": slot<BaseSlotProps, ComposerTriggerMenuState>({
      state: (state, { api }) => api.partState.triggerMenu(state),
      bind: (el, { api }) => hearComposed(el, api.triggerEvents),
    }),
    // The category's name over its items.
    "trigger-heading": slot<BaseSlotProps, { label: string }>({
      present: (state) => state.triggerCategory !== null,
      state: (state) => ({ label: state.triggerCategory ?? "" }),
    }),
    // The host's controls, as many as fit in the row; the controls-more part holds the rest.
    controls: slot<ComposerControlsProps, ComposerControlsState>({
      props: { count: "number" },
      state: (state, { props }) => ({ shown: state.controlsFit ?? props.count }),
      attrs: (state) => ({ "data-overflowing": state.controlsFit === null ? undefined : "" }),
      bind: (el, part) => part.api.bindControls(el, () => part.props.count),
    }),
    "controls-more": slot<BaseSlotProps, ComposerControlsMoreState>({
      present: (state) => state.controlsFit !== null,
      state: () => ({ "aria-label": "More controls" }),
    }),
    // Pointer only, as Backspace goes back from the keyboard: focus stays in the editor.
    "trigger-back": slot({
      press: ({ api }) => api.triggerBack(),
      attrs: () => ({ "aria-hidden": "true" }),
      on: { mousedown: (event) => event.preventDefault() },
    }),
    // Stays mounted while empty, so the first attachment plays its entrance like the rest.
    attachments: slot<ComposerAttachmentsProps, ComposerAttachmentsState>({
      props: { items: "value", onRemove: "value", onRetry: "value" },
      attrs: (state, { props }) => ({
        "data-host-attachments": props.items?.length
          ? props.items.some((item) => item.error || item.progress !== undefined)
            ? "blocked"
            : "ready"
          : undefined,
        "data-empty":
          !props.items?.length && !state.value.attachments.length && !state.attachmentsClosing
            ? ""
            : undefined,
      }),
      state: (state, { api, props }) => api.partState.attachments(state, props),
      bind: (el, { api }) => api.bindAttachments(el),
    }),
    submit: slot({
      role: "button",
      focus: "native",
      present: (state) => !state.running && !(state.pending && state.canStop),
      press: ({ api }, event) => api.submit(event),
      attrs: (state) => ({
        type: "button",
        "aria-label": "Send",
        "aria-disabled":
          state.pending ||
          state.steerPending ||
          (canHold(state) && state.held) ||
          state.disabled ||
          !sendable(state)
            ? "true"
            : undefined,
        "data-pending": state.pending ? "" : undefined,
        "data-motion": state.motion,
      }),
      // Keeps focus in the editor when a pointer presses it.
      on: { mousedown: (event) => event.preventDefault() },
      bind: (el, part) => {
        part.api.enterSubmit(el);
        return bindActionContent(el, part.api.recovery.bind(el, part));
      },
    }),
    steer: slot<BaseSlotProps, ComposerSteerState>({
      role: "button",
      focus: "native",
      present: showsSend,
      press: ({ api }, event) => api.sendDraft(event),
      state: (state, { api }) => api.partState.steer(state),
      attrs: (state, { api }) => {
        const mode = state.canSteer ? state.steerMode : "queue";
        const keys = state.keys?.[mode];
        const hint = mode === "steer" ? WORDS.steerTooltip : WORDS.queueHint;
        return {
          type: "button",
          title: keys ? `${hint} · ${keys.label}` : hint,
          "aria-keyshortcuts": keys?.aria,
          "aria-disabled":
            state.pending ||
            (!state.canSteer && (state.held || !api.ownsDraft())) ||
            state.steerPending ||
            state.disabled ||
            !sendable(state)
              ? "true"
              : undefined,
          "aria-busy": state.steerPending ? "true" : undefined,
          "data-pending": state.steerPending ? "" : undefined,
          "data-steer-mode": mode,
          "data-motion": state.motion,
        };
      },
      on: { mousedown: (event) => event.preventDefault() },
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    // Wraps UI SDK Menu, which holds Send, its chevron and the other ways to send; on Web Components it hears the
    // menu's events.
    "send-menu": slot<BaseSlotProps, ComposerSendMenuState>({
      present: showsSend,
      state: (state, { api }) => api.partState.sendMenu(state),
      attrs: (state) => ({ "data-open": state.sendMenuOpen ? "" : undefined, "data-motion": state.motion }),
      bind: (el, { api }) => hearComposed(el, api.sendMenuEvents),
    }),
    // Wraps UI SDK's `MenuTrigger`, which agents don't see: `steer`, `queue` and `stopAndSend` are its actions.
    "send-menu-trigger": slot<BaseSlotProps, ComposerSendMenuTriggerState>({
      present: (state) =>
        state.canSteer && showsSend(state) && state.steerModes.length + (state.stopAndSend ? 1 : 0) > 1,
      state: (state, { api }) => api.partState.sendMenuTrigger(state),
    }),
    stop: slot({
      role: "button",
      focus: "native",
      present: (state) => (state.pending || state.running) && state.canStop,
      press: ({ api }, event) => api.stop?.(event),
      attrs: (state) => ({
        type: "button",
        // A submission still uploading its files can be cancelled; past that, Stop ends the reply.
        "aria-label": !state.running && state.uploading ? WORDS.cancelSending : WORDS.stopGenerating,
        // Send is the one primary while it shows, so Stop turns quiet.
        "data-quiet": showsSend(state) ? "" : undefined,
        "data-motion": state.motion,
      }),
      on: { mousedown: (event) => event.preventDefault() },
      bind: (el, part) => bindActionContent(el, part.api.recovery.bind(el, part)),
    }),
    restored: slot({
      role: "status",
      present: (state) => state.restored,
      attrs: (state) => ({ "data-motion": state.motion }),
    }),
    discard: slot({
      role: "button",
      focus: "native",
      present: (state) => state.restored,
      press: ({ api }, event) => api.discardDraft?.(event),
      attrs: (state) => ({
        type: "button",
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-kind-button": "",
      }),
      bind: (el, part) => part.api.discardRecovery.bind(el, part),
    }),
    stash: slot({
      role: "button",
      focus: "native",
      present: (state) => state.canStash && !state.stashed,
      press: ({ api }, event) => api.stashDraft?.(event),
      attrs: (state, { api }) => ({
        type: "button",
        "aria-label": "Stash draft",
        "aria-disabled": api.stashDraft ? undefined : "true",
        "data-kind-button": "",
        "data-motion": state.motion,
      }),
    }),
    "restore-stash": slot({
      role: "button",
      focus: "native",
      present: (state) => state.canStash && state.stashed,
      press: ({ api }, event) => api.restoreStash?.(event),
      attrs: (state, { api }) => ({
        type: "button",
        "aria-label": "Restore stashed draft",
        "aria-disabled": api.restoreStash ? undefined : "true",
        "data-kind-button": "",
        "data-motion": state.motion,
      }),
    }),
  }),
  agent: {
    actions: [
      "setValue",
      "insertToken",
      "removeAttachment",
      "submit",
      "steer",
      "queue",
      "stopAndSend",
      "stop",
      "discardDraft",
      "stashDraft",
      "restoreStash",
    ],
  },
});
