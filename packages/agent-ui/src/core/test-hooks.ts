/** A component's test driver: what `@kind-ui/agent-ui/testing` calls to drive it as a person would. */
export type TestDriver = Record<string, (...args: never[]) => unknown>;

// Shared through the global registry, so the testing entry finds drivers without bundling core, and a page holding
// two copies of the package still has one set.
const KEY = Symbol.for("kind-ui.test-drivers@1");

/** Every element with a test driver, by kind. */
export const testDrivers = (): WeakMap<Element, Record<string, TestDriver>> => {
  const scope = globalThis as { [KEY]?: WeakMap<Element, Record<string, TestDriver>> };
  scope[KEY] ??= new WeakMap();
  return scope[KEY];
};

/** Registers `driver` for `el` while it's bound, and returns a function that removes it. */
export function registerTestDriver(el: Element, kind: string, driver: TestDriver): () => void {
  const drivers = testDrivers();
  const own = drivers.get(el) ?? {};
  own[kind] = driver;
  drivers.set(el, own);
  return () => {
    if (drivers.get(el)?.[kind] === driver) delete own[kind];
  };
}
