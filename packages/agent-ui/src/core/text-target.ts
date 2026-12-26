import type { ChangeSource } from "@ui-sdk/core";
import type { QueueItem } from "../types/index.js";

export type HeldMessage = {
  item: QueueItem;
  edit?: (source: ChangeSource) => boolean;
  remove?: () => boolean;
  send?: () => boolean;
};

export type BindHeldQueue = (show: (message: HeldMessage | undefined) => void) => () => void;

export const TAKE_BACK_SHORTCUT = "alt+ArrowUp";

/** `"dictation"` adds text after a space; `"queue-edit"` takes back a queued or withdrawn message, after a line break. */
export type TextInsertReason = "dictation" | "queue-edit";

type Insert = (text: string, source: ChangeSource, reason: TextInsertReason) => boolean;

/** What a target tells a source docked inside it: whether a turn runs, or `null` once it's no longer docked. */
export type TextSourceLink = {
  /** Takes back the last item, handing its text to the target. Returns whether there was one. */
  takeBack: (source: ChangeSource) => boolean;
  dock: (running: boolean | null, takeBackEnabled: boolean, hold?: BindHeldQueue) => void;
  acceptsHeld?: () => boolean;
  hasHeld?: () => boolean;
};

/** Elements that take text another component produces, like a Composer's root taking dictated text. */
const targets = new Map<
  Element,
  {
    insert: Insert;
    accepts: () => boolean;
    update: () => void;
    takeBack: (source: ChangeSource) => boolean;
  }
>();
/** Elements that hand text back to the target around them, like a Queue docked in a Composer. */
const sources = new Map<Element, TextSourceLink>();

const targetAround = (el: Element | undefined) => {
  for (let node = el?.parentElement; node; node = node.parentElement) {
    const target = targets.get(node);
    if (target) return target;
  }
  return undefined;
};

/**
 * Makes `el` take text through `insert`, which returns whether it did, and docks the sources inside it. Call the
 * returned `update` when running or take-back availability changes; `cleanup` undocks them.
 */
export const bindTextTarget = (
  el: Element,
  insert: Insert,
  running: () => boolean = () => false,
  accepts: () => boolean = () => true,
  takeBackEnabled: () => boolean = () => false,
  bindHeldQueue?: BindHeldQueue,
) => {
  const target = {
    insert,
    accepts,
    takeBack: (source: ChangeSource) => shortcutSource(inside())?.takeBack(source) ?? false,
    update: () => {
      const active = running();
      const canTakeBack = takeBackEnabled();
      const links = inside();
      const receiver = links.find(([, link]) => link.acceptsHeld?.())?.[1];
      const dock = (link: TextSourceLink, shortcut: TextSourceLink | undefined) =>
        link.dock(active, link === shortcut && canTakeBack, link === receiver ? bindHeldQueue : undefined);
      const shortcut = shortcutSource(links);
      for (const [, link] of links) dock(link, shortcut);
      const current = shortcutSource(links);
      if (current !== shortcut) {
        if (shortcut) dock(shortcut, current);
        if (current) dock(current, current);
      }
    },
  };
  const inside = (): [Element, TextSourceLink][] =>
    [...sources].filter(([source]) => el.contains(source) && targetAround(source) === target);
  const shortcutSource = (links: ReturnType<typeof inside>) =>
    (bindHeldQueue && links.find(([, link]) => link.hasHeld?.())?.[1]) || links[0]?.[1];
  targets.set(el, target);
  target.update();
  return {
    update: target.update,
    cleanup: () => {
      for (const [, link] of inside()) link.dock(null, false);
      if (targets.get(el) === target) targets.delete(el);
    },
  };
};

/** Hands `text`, caused by `source`, to the nearest target around `el`, and returns whether one took it. */
export const insertText = (
  el: Element | undefined,
  text: string,
  source: ChangeSource,
  reason: TextInsertReason = "dictation",
): boolean => targetAround(el)?.insert(text, source, reason) ?? false;

/**
 * The nearest target around `el`, else the first target inside the nearest ancestor that holds one, like the Composer
 * beside a Conversation whose message gives its text back. Climbs through `parentNode`, so a shadow root holding both
 * counts. Read it while `el` is in the page; the returned `insert` works after `el` leaves.
 */
export const textTargetNearby = (el: Element | undefined): Insert | undefined => {
  const around = targetAround(el);
  if (around) return around.insert;
  for (let node: Node | null | undefined = el?.parentNode; node; node = node.parentNode) {
    for (const [target, { insert }] of targets) if (node.contains(target)) return insert;
  }
  return undefined;
};

/** Hands `text` to `textTargetNearby(el)`, and returns whether one took it. */
export const insertTextNearby = (
  el: Element | undefined,
  text: string,
  source: ChangeSource,
  reason: TextInsertReason,
): boolean => textTargetNearby(el)?.(text, source, reason) ?? false;

/** Whether a target around `el` would take text now, so a source can keep its item until one does. */
export const canInsertText = (el: Element | undefined): boolean => targetAround(el)?.accepts() ?? false;

/** Registers `el` as a source and docks it in the target around it, if any. */
export const bindTextSource = (el: Element, link: TextSourceLink) => {
  const update = () => targetAround(el)?.update();
  sources.set(el, link);
  update();
  return {
    update,
    cleanup: () => {
      if (sources.get(el) === link) sources.delete(el);
      link.dock(null, false);
      update();
    },
  };
};

/** Takes back the held item, or the last item of the first docked source. */
export const takeBackText = (el: Element, source: ChangeSource): boolean =>
  targets.get(el)?.takeBack(source) ?? false;
