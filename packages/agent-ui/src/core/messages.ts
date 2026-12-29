import type { CheckpointMessages } from "./checkpoint/messages.js";
import type { CopyMessages } from "./clipboard.js";
import type { CodeBlockMessages } from "./code-block/messages.js";
import type { ConnectionStatusMessages } from "./connection-status/messages.js";
import type { ConversationMessages } from "./conversation/messages.js";
import type { DiffMessages } from "./diff/messages.js";
import type { FileTreeMessages } from "./file-tree/messages.js";
import type { FullScreenMessages } from "./full-screen.js";
import type { GuardrailNoticeMessages } from "./guardrail-notice/messages.js";
import type { MarkdownTableMessages } from "./markdown-table/messages.js";
import type { MarkdownMessages } from "./markdown-view/messages.js";
import type { ModelSelectorMessages } from "./model-selector/messages.js";
import type { NoticeMessages } from "./notice/messages.js";
import type { PickerMessages } from "./picker/messages.js";
import type { ReviewThreadMessages } from "./review-thread/messages.js";
import type { ShareDialogMessages } from "./share-dialog/messages.js";
import type { ShortcutsSheetMessages } from "./shortcuts-sheet/messages.js";
import type { TerminalMessages } from "./terminal/messages.js";
import type { ThreadSearchMessages } from "./thread-search/messages.js";
import type { ToasterMessages } from "./toaster.js";

/** Values a message fills in for its `{name}` placeholders. Numbers are formatted for the messages' `locale`. */
export type LabelParams = Record<string, string | number>;

/**
 * Forms of a message chosen by `params.count` through `Intl.PluralRules` for the messages' `locale`, each with the
 * same placeholders as a plain message: `{ one: "{count} file", other: "{count} files" }`.
 */
export type PluralLabel = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

/**
 * One message: text with `{name}` placeholders, plural forms, or a function of its params for anything else, like
 * a language's grammar the placeholders can't express.
 */
export type Label<Params extends LabelParams = LabelParams> =
  string | PluralLabel | ((params: Params) => string);

/** Replacements for some of a catalog's messages: each one left out keeps its default. */
export type Labels<Catalog> = { [Key in keyof Catalog]?: Catalog[Key] };

/**
 * Every component's messages, by component. Each component's keys and English defaults are on its docs page and in
 * the Localization guide.
 */
export interface MessageCatalogs {
  /** Copy announcements shared by Code Block, Markdown Table, Notice and Diff. */
  copy: CopyMessages;
  /** Full screen and zoom controls, for Code Block. */
  fullScreen: FullScreenMessages;
  /** Notice's Dismiss and variant names, which Guardrail Notice shares. */
  notice: NoticeMessages;
  checkpoint: CheckpointMessages;
  codeBlock: CodeBlockMessages;
  connectionStatus: ConnectionStatusMessages;
  conversation: ConversationMessages;
  diff: DiffMessages;
  fileTree: FileTreeMessages;
  guardrailNotice: GuardrailNoticeMessages;
  markdown: MarkdownMessages;
  markdownTable: MarkdownTableMessages;
  reviewThread: ReviewThreadMessages;
  toaster: ToasterMessages;
  modelSelector: ModelSelectorMessages;
  picker: PickerMessages;
  shareDialog: ShareDialogMessages;
  shortcutsSheet: ShortcutsSheetMessages;
  terminal: TerminalMessages;
  threadSearch: ThreadSearchMessages;
}

/**
 * Messages for a page or part of one: the language plural forms and numbers follow, and replacements for any
 * component's messages. A component's own `labels` win over these.
 */
export type Messages = {
  /**
   * The BCP 47 language tag plural forms and numbers in placeholders follow.
   * @default "en"
   */
  locale?: string;
} & { [Component in keyof MessageCatalogs]?: Labels<MessageCatalogs[Component]> };

/** Reads a component's message by key, filling in its params. */
export type Translate<Catalog> = (key: keyof Catalog & string, params?: LabelParams) => string;

/** A component's catalog: its name in `Messages`, the shared catalogs it also reads, and its English defaults. */
export type LabelDefinition<Catalog> = {
  name: keyof MessageCatalogs;
  shared?: readonly (keyof MessageCatalogs)[];
  defaults: Catalog;
};

/** The options a component with messages takes. */
export type LabelOptions<Catalog> = {
  /**
   * Messages for every component, which each layer's provider passes down. On Web Components, the nearest
   * `provideMessages` above the element gives them when this isn't set.
   */
  messages?: Messages | undefined;
  /** Replacements for this instance's messages, over `messages`. Each one left out keeps its default. */
  labels?: Labels<Catalog> | undefined;
};

const PLACEHOLDER = /\{(\w+)\}/g;

const pluralRules = new Map<string, Intl.PluralRules>();
const numberFormats = new Map<string, Intl.NumberFormat>();

const cachedIntl = <Value>(cache: Map<string, Value>, locale: string, make: (locale: string) => Value) => {
  let value = cache.get(locale);
  if (!value) {
    try {
      value = make(locale);
    } catch {
      // An invalid tag reads as English, so a typo never throws in a render.
      value = make("en");
    }
    cache.set(locale, value);
  }
  return value;
};

/** Fills in a message's placeholders, choosing a plural form by `params.count`. */
export function formatLabel(message: Label, params: LabelParams = {}, locale = "en"): string {
  return renderLabel(message, params, locale, locale);
}

function renderLabel(message: Label, params: LabelParams, locale: string, pluralLocale: string): string {
  if (typeof message === "function") return message(params);
  let text: string;
  if (typeof message === "string") text = message;
  else {
    const count = Number(params.count);
    const rule = cachedIntl(pluralRules, pluralLocale, (tag) => new Intl.PluralRules(tag)).select(
      Number.isFinite(count) ? count : 0,
    );
    text = message[rule] ?? message.other;
  }
  return text.replace(PLACEHOLDER, (whole: string, name: string) => {
    const value = Object.hasOwn(params, name) ? params[name] : undefined;
    if (value === undefined) return whole;
    return typeof value === "number"
      ? cachedIntl(numberFormats, locale, (tag) => new Intl.NumberFormat(tag)).format(value)
      : value;
  });
}

const lookup = (catalog: unknown, key: string): Label | undefined => {
  if (!catalog || typeof catalog !== "object" || !Object.hasOwn(catalog, key)) return undefined;
  const value = (catalog as Record<string, unknown>)[key];
  return typeof value === "string" || typeof value === "function" || (value && typeof value === "object")
    ? (value as Label)
    : undefined;
};

const sameEntries = (a: object, b: object, same: (x: unknown, y: unknown) => boolean) => {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
  );
};

// Plural forms compare by their words, so an inline `{ one, other }` keeps its translator; functions by identity.
const sameLabel = (a: unknown, b: unknown) =>
  Object.is(a, b) ||
  (typeof a === "object" &&
    a !== null &&
    typeof b === "object" &&
    b !== null &&
    sameEntries(a, b, Object.is));

const sameLabels = (a: object | undefined, b: object | undefined) =>
  a === b || (!!a && !!b && sameEntries(a, b, sameLabel));

/**
 * Reads a component's messages: its `labels`, then its own entry in `messages`, then the shared catalogs it reads,
 * then its English default.
 */
export function translate<Catalog>(
  definition: LabelDefinition<Catalog>,
  options: LabelOptions<Catalog> = {},
): Translate<Catalog> {
  const { messages, labels } = options;
  const locale = messages?.locale ?? "en";
  return ((key: string, params?: LabelParams) => {
    const message =
      lookup(labels, key) ??
      lookup(messages?.[definition.name], key) ??
      definition.shared?.reduce<Label | undefined>(
        (found, name) => found ?? lookup(messages?.[name], key),
        undefined,
      );
    return message === undefined
      ? renderLabel(lookup(definition.defaults, key) ?? key, params ?? {}, locale, "en")
      : formatLabel(message, params, locale);
  }) as Translate<Catalog>;
}

type Cached = { labels: object | undefined; t: Translate<never> };
const translators = new WeakMap<object, WeakMap<object, Cached[]>>();
const NO_MESSAGES = {};
const KEPT = 16;

/**
 * The translator for a component's options, the same function while `messages` is the same object and `labels`
 * holds the same values, so state that holds it changes only when the words do: a host passing a new `labels`
 * object of the same words each render renders nothing new. A function label compares by identity, so keep it stable.
 */
export function translatorFor<Catalog>(
  definition: LabelDefinition<Catalog>,
  options: LabelOptions<Catalog>,
): Translate<Catalog> {
  let byMessages = translators.get(definition);
  if (!byMessages) {
    byMessages = new WeakMap();
    translators.set(definition, byMessages);
  }
  const key = options.messages ?? NO_MESSAGES;
  let cached = byMessages.get(key);
  if (!cached) {
    cached = [];
    byMessages.set(key, cached);
  }
  const found = cached.find((each) => sameLabels(each.labels, options.labels));
  if (found) return found.t as Translate<Catalog>;
  const t = translate(definition, options);
  cached.push({ labels: options.labels, t: t as Translate<never> });
  if (cached.length > KEPT) cached.shift();
  return t;
}

const defined = (entry: object) =>
  Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined));

const mergedPairs = new WeakMap<Messages, WeakMap<Messages, Messages>>();

/** Puts one set of messages over another, component by component, as nested providers do. The same pair gives the same object. */
export function mergeMessages(
  outer: Messages | undefined,
  inner: Messages | undefined,
): Messages | undefined {
  if (!outer) return inner;
  if (!inner) return outer;
  let byInner = mergedPairs.get(outer);
  if (!byInner) {
    byInner = new WeakMap();
    mergedPairs.set(outer, byInner);
  }
  const kept = byInner.get(inner);
  if (kept) return kept;
  const merged: Record<string, unknown> = { ...outer };
  for (const [key, value] of Object.entries(inner)) {
    // An unset key, `locale: props.locale` in a nested provider, keeps the outer one's.
    if (value === undefined) continue;
    const before = merged[key];
    merged[key] =
      typeof value === "object" && value !== null && typeof before === "object" && before !== null
        ? { ...before, ...defined(value) }
        : value;
  }
  byInner.set(inner, merged as Messages);
  return merged as Messages;
}

const provided = new WeakMap<Node, Messages>();

const parentOf = (node: Node): Node | null =>
  node.parentNode ?? (node instanceof ShadowRoot ? node.host : null);

/**
 * The messages the nearest `provideMessages` above `node` gave, through shadow roots, merged with those above it.
 * Web Components read them as they connect.
 */
export function messagesFor(node: Node): Messages | undefined {
  const chain: Messages[] = [];
  for (let at: Node | null = node; at; at = parentOf(at)) {
    const messages = provided.get(at);
    if (messages) chain.push(messages);
  }
  // Merged from the outermost in, pair by pair, so the same chain gives the same object and components keep their words.
  return chain.reduceRight<Messages | undefined>((outer, each) => mergeMessages(outer, each), undefined);
}

/**
 * Gives every Web Component inside `root` (an element, a shadow root or the document) these messages, unless it has
 * its own `messages`. Calling it again, as when the language changes, updates the ones already on the page.
 */
export function provideMessages(root: Node, messages: Messages | undefined): void {
  if (messages) provided.set(root, messages);
  else provided.delete(root);
  const scope = root instanceof Document ? root.documentElement : root;
  if (!(scope instanceof Element || scope instanceof DocumentFragment)) return;
  const update = (container: Element | DocumentFragment) => {
    const elements =
      container instanceof Element
        ? [container, ...container.querySelectorAll("*")]
        : container.querySelectorAll("*");
    for (const element of elements) {
      if (element.localName.startsWith("kind-")) (element as { reconfigure?: () => void }).reconfigure?.();
      if (element.shadowRoot) update(element.shadowRoot);
    }
  };
  update(scope);
}

/** A Web Component root's `messages`: its own property, else what `provideMessages` gave above it. */
export function elementMessages(el: HTMLElement): Messages | undefined {
  return (el as { messages?: Messages }).messages ?? messagesFor(el);
}
