import type { ComposerTriggerDriver } from "./composer/composer.js";
import { testDrivers } from "./test-hooks.js";

/** Where a helper looks for a component: an element inside or around it, or a selector for one. */
export type TestTarget = Element | string;

export type TriggerTestOptions = {
  /**
   * How long to wait for the menu or the item, in milliseconds, since items can load as the query changes.
   * @default 2000
   */
  timeout?: number;
};

const COMPOSER = "composer-triggers";

const resolve = (target: TestTarget): Element => {
  if (typeof target !== "string") return target;
  const found = document.querySelector(target);
  if (!found) throw new Error(`No element matches ${target}`);
  return found;
};

const composerOf = (target: TestTarget): ComposerTriggerDriver => {
  const drivers = testDrivers();
  const el = resolve(target);
  const read = (node: Element) => drivers.get(node)?.[COMPOSER] as ComposerTriggerDriver | undefined;
  for (let node: Node | null = el; node; ) {
    const driver = node instanceof Element ? read(node) : undefined;
    if (driver) return driver;
    node = node instanceof ShadowRoot ? node.host : node.parentNode;
  }
  for (const node of el.querySelectorAll("*")) {
    const driver = read(node);
    if (driver) return driver;
  }
  throw new Error("No composer found at the target. Is it in the page?");
};

const waitFor = async <Value>(
  read: () => Value | undefined,
  timeout: number,
  failure: () => string,
): Promise<Value> => {
  const until = performance.now() + timeout;
  for (;;) {
    const value = read();
    if (value !== undefined) return value;
    if (performance.now() > until) throw new Error(failure());
    await new Promise((settle) => requestAnimationFrame(settle));
  }
};

/**
 * Opens a composer's `@` or `/` menu with `query` after its trigger, as typing them does, and resolves once it's
 * open. The menus open only on input the browser trusts, so a script's own events or a filled field don't open them;
 * this needs no focus, caret or keys.
 */
export async function openTrigger(
  target: TestTarget,
  trigger: string,
  query = "",
  { timeout = 2000 }: TriggerTestOptions = {},
): Promise<void> {
  const driver = composerOf(target);
  driver.open(trigger, query);
  await waitFor(
    () => (driver.isOpen() ? true : undefined),
    timeout,
    () => `The ${trigger} menu didn't open`,
  );
}

/** The items of a composer's open `@` or `/` menu, by value and label, before the typed query narrows them. */
export function triggerItems(target: TestTarget): { value: string; label: string }[] {
  return composerOf(target).items();
}

/**
 * Chooses an item of a composer's open `@` or `/` menu by its value or label, as Enter on it does, waiting for items
 * that load. A category opens its own items, which another call picks from.
 */
export async function pickTriggerItem(
  target: TestTarget,
  item: string,
  { timeout = 2000 }: TriggerTestOptions = {},
): Promise<void> {
  const driver = composerOf(target);
  await waitFor(
    () => {
      const items = driver.items();
      const found = items.find(({ value }) => value === item) ?? items.find(({ label }) => label === item);
      return found && driver.choose(found.value) ? true : undefined;
    },
    timeout,
    () =>
      `No item "${item}" to pick. The menu holds: ${
        driver
          .items()
          .map(({ label }) => label)
          .join(", ") || "nothing"
      }`,
  );
}

/** The helpers, for a test runner that drives the page from outside it, like Playwright's `page.evaluate`. */
export type KindTesting = {
  openTrigger: typeof openTrigger;
  pickTriggerItem: typeof pickTriggerItem;
  triggerItems: typeof triggerItems;
};

/** Puts the helpers on `window.kindTesting`, for a test runner that drives the page from outside it. */
export function installTestHooks(target: object = globalThis): KindTesting {
  const testing: KindTesting = { openTrigger, pickTriggerItem, triggerItems };
  (target as { kindTesting?: KindTesting }).kindTesting = testing;
  return testing;
}
