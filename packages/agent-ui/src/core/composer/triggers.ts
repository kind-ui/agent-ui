import { matchRanges } from "@ui-sdk/core/text-match";
import type {
  TriggerArgument,
  TriggerDefinition,
  TriggerMenuData,
  TriggerMenuDataItem,
} from "@ui-sdk/core/trigger-menu";
import type { ComposerTriggerItem } from "./draft.js";

/** Loads a category's items for what's typed after it, like a file search. Abort when `signal` does. */
export type ComposerTriggerLoader = (
  query: string,
  context: { signal: AbortSignal },
) => PromiseLike<readonly ComposerTriggerItem[]> | readonly ComposerTriggerItem[];

/**
 * A mention that lists items of its own, like Files or Threads. Choosing it writes `@Files ` and lists `items`; one
 * of those becomes the mention. Backspace past the list's start goes back.
 */
export type ComposerMentionCategory = ComposerTriggerItem & {
  /** The items, or a loader called with what's typed once typing pauses. */
  items: readonly ComposerTriggerItem[] | ComposerTriggerLoader;
};

/** A typed value a command asks for after its name, like `/model <name>`. */
export type ComposerCommandArgument = {
  name: string;
  /** Shown at the caret until it's typed. Defaults to `<name>`. */
  hint?: string;
  required?: boolean;
  /** Suggestions; without them, it's free text. */
  items?: readonly string[];
};

/** A `/` command. With `send`, choosing it sends the draft at once. */
export type ComposerCommand = ComposerTriggerItem & {
  arguments?: readonly ComposerCommandArgument[];
  send?: boolean;
};

/** Suggestions for a host-defined trigger character. */
export type ComposerTrigger = {
  char: string;
  boundary: "start" | "word" | "any";
  items: readonly ComposerTriggerItem[];
  /** Return `insert` or `submit` to insert the choice, or nothing to handle it entirely yourself. */
  onPick?: (item: ComposerTriggerItem) => "insert" | "submit" | void;
};

export const isCategory = (
  item: ComposerTriggerItem | ComposerMentionCategory,
): item is ComposerMentionCategory => "items" in item && item.items !== undefined;

/** An item the Trigger Menu lists: `category` marks one that lists items of its own. */
export type ComposerTriggerRow = TriggerMenuDataItem &
  Pick<ComposerTriggerItem, "value" | "label" | "description"> & { category?: true };

/** A group's heading and its items. */
export type ComposerTriggerSection = { type: "group"; label: string; items: ComposerTriggerRow[] };

type Row = ComposerTriggerRow;

// Sections in first-seen order; items without a group come first.
function sections(rows: Row[], groups: (string | undefined)[]): TriggerMenuData {
  const order: string[] = [];
  const byGroup = new Map<string, Row[]>();
  const loose: Row[] = [];
  rows.forEach((row, index) => {
    const group = groups[index];
    if (group === undefined || group === "") {
      loose.push(row);
      return;
    }
    if (!byGroup.has(group)) {
      order.push(group);
      byGroup.set(group, []);
    }
    byGroup.get(group)?.push(row);
  });
  return [
    ...loose,
    ...order.map((label) => ({ type: "group" as const, label, items: byGroup.get(label) ?? [] })),
  ];
}

const row = ({ value, label, description }: ComposerTriggerItem): Row => ({
  value,
  label,
  ...(description === undefined ? {} : { description }),
});

/** Each list's items by their value: `"@"`, `"/"`, and `"@"` and a category's value for that category's. */
export type ComposerTriggerScopes = Map<string, Map<string, ComposerTriggerRow>>;

/**
 * The Trigger Menu's `@` and `/` triggers. A category is an item with one argument holding its items, so UI SDK lists
 * them, loads them and goes back on Backspace. `scopes` gets every list's items, a category's replaced by each load:
 * the argument reports only the chosen value, and Web Components draws its items without their descriptions.
 */
export function composerTriggers(
  mentions: readonly (ComposerTriggerItem | ComposerMentionCategory)[] | undefined,
  commands: readonly ComposerCommand[] | undefined,
  scopes: ComposerTriggerScopes,
  custom: readonly ComposerTrigger[] | undefined,
  insertCustom: NonNullable<TriggerDefinition["insert"]>,
): TriggerDefinition[] {
  scopes.clear();
  const keep = (scope: string, rows: Row[]) => {
    scopes.set(scope, new Map(rows.map((entry) => [entry.value, entry])));
    return rows;
  };
  const listed = (scope: string, items: readonly ComposerTriggerItem[]) =>
    sections(
      keep(scope, items.map(row)),
      items.map((item) => item.group),
    );
  const triggers: TriggerDefinition[] = [];
  if (mentions) {
    const categories = new Set<string>();
    const entries = mentions.map((mention): Row => {
      if (!isCategory(mention)) return row(mention);
      categories.add(mention.value);
      const { items } = mention;
      const argument: TriggerArgument = {
        name: mention.value,
        // The heading over the list names the category, so no hint repeats it at the caret.
        hint: "",
        required: true,
        allowCustomValue: false,
        items:
          typeof items === "function"
            ? async (query, { signal }) => listed(`@${mention.value}`, await items(query, { signal }))
            : listed(`@${mention.value}`, items),
      };
      return { ...row(mention), category: true, arguments: [argument] };
    });
    triggers.push({
      char: "@",
      type: "mention",
      filter: (item, query) =>
        matchRanges(item.label, query, "contains").length > 0 ||
        ("arguments" in item &&
          !mentions.some((mention) => matchRanges(mention.label, query, "startsWith").length)),
      items: sections(
        keep("@", entries),
        mentions.map((mention) => mention.group),
      ),
      // A category's item becomes the mention, in place of `@Files ` and what was typed after it.
      insert: (item, { arguments: values }) => {
        const value = String(item.value);
        const chosen = categories.has(value) ? values[value] : undefined;
        return chosen === undefined
          ? { type: "mention", value, label: item.label }
          : { type: "mention", value: chosen, label: scopes.get(`@${value}`)?.get(chosen)?.label ?? chosen };
      },
    });
  }
  if (commands) {
    triggers.push({
      char: "/",
      boundary: "start",
      type: "command",
      items: sections(
        keep("/", commands.map(row)).map((entry, index) => {
          const command = commands[index] as ComposerCommand;
          return {
            ...entry,
            ...(command.send ? { after: "submit" as const } : {}),
            ...(command.arguments
              ? {
                  arguments: command.arguments.map(({ items, ...argument }) => ({
                    ...argument,
                    ...(items ? { items: items.map((value) => ({ value, label: value })) } : {}),
                  })),
                }
              : {}),
          };
        }),
        commands.map((command) => command.group),
      ),
    });
  }
  for (const { char, boundary, items } of custom ?? []) {
    if (scopes.has(char)) continue;
    triggers.push({
      char,
      boundary: boundary === "any" ? "anywhere" : boundary,
      items: listed(char, items),
      insert: insertCustom,
    });
  }
  return triggers;
}
