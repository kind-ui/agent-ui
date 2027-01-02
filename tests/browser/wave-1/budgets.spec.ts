import { expect, type Page, type TestInfo, test } from "@playwright/test";
import { coldStyleVisits, startTrace } from "../budgets/cold-render.js";
import { type Budgets, budgets as react } from "../budgets/react.js";
import { budgets as solid } from "../budgets/solid.js";
import { budgets as svelte } from "../budgets/svelte.js";
import { budgets as vue } from "../budgets/vue.js";
import { budgets as web } from "../budgets/web.js";
import { layerOf } from "../layer.js";

const tables = { react, web, vue, svelte, solid };

// Count budgets: deterministic counts, never timings. Each runs at two list sizes against one limit, so work that
// grows with the list fails. Each layer's limits are in `tests/browser/budgets/<layer>.ts` (plan D12); a case the
// layer has no budget for yet is skipped.
// Each test reads its budget before it loads a page, so a layer with no entry for a case skips it (plan D12)
// rather than failing on a page it hasn't ported yet.
let BUDGETS: Budgets;
const useBudgets = (testInfo: TestInfo) => {
  const layer = layerOf(testInfo);
  const table: Partial<Budgets> = tables[layer];
  BUDGETS = new Proxy(table as Budgets, {
    get(target, key: keyof Budgets) {
      test.skip(!(key in target), `no ${layer} budget for ${String(key)} yet`);
      return target[key];
    },
  });
};
const SIZES = [10, 500];

type Counts = { writes: number; renders: number; notified: number; layoutReads: number };
type Fixture = {
  kindCounts: { reset(): void; read(): Counts };
  kindConversation: { append(n?: number): void; stream(chunk: string): void };
  kindMarkdown: { records: { parses: number }[]; append(chunk: string): void };
  kindRemount(): void;
  kindTerminal: { append(id: string, text: string): void };
  kindTranscript: { set(id: string, next: Record<string, unknown>): void };
  kindContext: { add(): void };
  kindAiChat: { push(text: string): void };
  kindTable: { append(id: string): void };
  kindQueueLayoutReads: number;
};
type Position = { key: string; offset: number; atEnd: boolean };
type Restore = { kindRestore: { position(): Position | undefined; restore(at: Position): void } };
type Fiber = {
  tag: number;
  flags: number;
  child: Fiber | null;
  sibling: Fiber | null;
  alternate: Fiber | null;
};

function instrument() {
  let writes = 0;
  let renders = 0;
  let layoutReads = 0;
  // UI SDK reads each attribute of a shown part it notifies before it writes, so the elements read are those parts.
  let notified = 0;
  let read = new WeakSet<Element>();
  const { getAttribute } = Element.prototype;
  Element.prototype.getAttribute = function (this: Element, name: string) {
    if (!read.has(this)) {
      read.add(this);
      notified++;
    }
    return getAttribute.call(this, name);
  };

  const countCalls = <T extends object>(target: T, name: keyof T) => {
    const original = target[name] as (...args: unknown[]) => unknown;
    Object.assign(target, {
      [name](this: unknown, ...args: unknown[]) {
        layoutReads++;
        return original.apply(this, args);
      },
    });
  };
  countCalls(Element.prototype, "getBoundingClientRect");
  countCalls(Element.prototype, "getClientRects");
  countCalls(window, "getComputedStyle");
  const countGetters = (prototype: object, names: string[]) => {
    for (const name of names) {
      const { get } = Object.getOwnPropertyDescriptor(prototype, name) as PropertyDescriptor;
      Object.defineProperty(prototype, name, {
        get(this: unknown) {
          layoutReads++;
          return get?.call(this);
        },
      });
    }
  };
  countGetters(Element.prototype, [
    "clientWidth",
    "clientHeight",
    "scrollWidth",
    "scrollHeight",
    "scrollTop",
  ]);
  countGetters(HTMLElement.prototype, ["offsetWidth", "offsetHeight", "offsetTop", "offsetLeft"]);

  // React DevTools' global hook: a function component rendered when it performed work (a render that bails
  // out on equal state did not), and an unchanged subtree keeps its children. A `memo` with a compare
  // function (tag 14) is left out, since the component inside it counts.
  const performedWork = 1;
  const components = new Set([0, 11, 15]);
  const countRenders = (fiber: Fiber) => {
    const previous = fiber.alternate;
    if (components.has(fiber.tag) && (!previous || fiber.flags & performedWork)) renders++;
    if (previous && previous.child === fiber.child) return;
    for (let child = fiber.child; child; child = child.sibling) countRenders(child);
  };
  // Vue's development build reports each component update to its DevTools hook.
  const vueHook = { emit: (event: string) => event === "component:updated" && renders++, on() {}, off() {} };
  Object.assign(window, {
    __VUE_DEVTOOLS_GLOBAL_HOOK__: vueHook,
    __REACT_DEVTOOLS_GLOBAL_HOOK__: {
      supportsFiber: true,
      inject: () => 1,
      onCommitFiberRoot: (_id: number, root: { current: Fiber }) => countRenders(root.current),
      onCommitFiberUnmount() {},
      onPostCommitFiberRoot() {},
    },
  });

  // UI SDK's `announce` empties its shared live region at once and writes the text in a 100 ms timer, which a later
  // `announce` cancels. Whether those writes land in a run depends on how long the page takes, so they're left out.
  const announcer = (node: Node) => node instanceof Element && node.hasAttribute("data-ui-sdk-announcer");
  const counted = (records: MutationRecord[]) =>
    records.filter((record) => !announcer(record.target) && ![...record.addedNodes].some(announcer)).length;
  const observer = new MutationObserver((records) => {
    writes += counted(records);
  });
  observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  Object.assign(window, {
    kindCounts: {
      reset() {
        observer.takeRecords();
        read = new WeakSet();
        writes = renders = notified = layoutReads = 0;
      },
      read: () => ({ writes: writes + counted(observer.takeRecords()), renders, notified, layoutReads }),
    },
  });
}

// Trace snapshots read every element's layout and attributes.
test.use({ trace: "off" });
test.beforeEach(({ page }, testInfo) => {
  useBudgets(testInfo);
  if (process.env.KIND_COLD_RENDER !== "1") return page.addInitScript(instrument);
});

const frames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

/**
 * Waits until every finite animation has ended and the page then writes nothing for five frames in a row, so
 * work an earlier step started (an entrance that writes as it ends) isn't counted.
 */
const quiet = () =>
  new Promise<void>((resolve) => {
    let changed = false;
    const observer = new MutationObserver(() => {
      changed = true;
    });
    observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    let still = 0;
    let frame = 0;
    const animating = () =>
      document
        .getAnimations()
        .some(
          (animation) =>
            animation.playState === "running" &&
            animation.timeline instanceof DocumentTimeline &&
            (animation.effect?.getComputedTiming().iterations ?? 1) === 1,
        );
    const tick = () => {
      still = changed || animating() ? 0 : still + 1;
      changed = false;
      if (still >= 5 || ++frame >= 300) {
        observer.disconnect();
        resolve();
      } else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

/** The most of each count that `action` took in one of `times` runs, each settled for two frames. */
async function most(page: Page, times: number, action: string): Promise<Counts> {
  const all: Counts[] = [];
  for (let run = 0; run < times; run++) {
    await page.evaluate(() => (window as unknown as Fixture).kindCounts.reset());
    await page.evaluate(action);
    await page.evaluate(frames);
    all.push(await page.evaluate(() => (window as unknown as Fixture).kindCounts.read()));
  }
  const max = (key: keyof Counts) => Math.max(...all.map((counts) => counts[key]));
  return {
    writes: max("writes"),
    renders: max("renders"),
    notified: max("notified"),
    layoutReads: max("layoutReads"),
  };
}

const openConversation = async (page: Page, name: string) => {
  await page.goto(`/?c=conversation&case=${name}`);
  await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
};

test("typing a new Composer draft does not remeasure a held Queue row", async ({ page }) => {
  await page.goto("/?c=composer&case=full&engine&motion=full");
  const editor = page.getByRole("textbox", { name: "Prompt" });
  await editor.pressSequentially("Held");
  await editor.press("Enter");
  const row = page.locator('[data-slot="kind-queue-item"]');
  await expect(row).toContainText("Held");
  await expect(row.getByRole("button", { name: "Edit" })).toBeEnabled();
  await expect(editor).toBeFocused();
  await page.evaluate(frames);
  await page
    .locator('[data-slot="kind-queue-item"], [data-slot="kind-queue-section"]')
    .evaluateAll((parts) => {
      const fixture = window as unknown as Fixture;
      fixture.kindQueueLayoutReads = 0;
      for (const part of parts) {
        const measure = part.getBoundingClientRect.bind(part);
        part.getBoundingClientRect = () => {
          fixture.kindQueueLayoutReads++;
          return measure();
        };
      }
    });
  await page.keyboard.type("New draft");
  await page.evaluate(frames);
  expect(await page.evaluate(() => (window as unknown as Fixture).kindQueueLayoutReads)).toBe(0);
  await expect(editor).toHaveText("New draft");
  await expect(row.getByRole("button", { name: "Edit" })).toHaveCount(0);
});

for (const size of SIZES) {
  test(`a streamed token in a ${size}-row conversation`, async ({ page }) => {
    const limit = BUDGETS.conversationStream;
    await openConversation(page, `chat-${size}`);
    const counts = await most(page, 20, 'kindConversation.stream(" streamed")');
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
  });

  test(`following a new message in a ${size}-row conversation`, async ({ page }) => {
    const limit = BUDGETS.conversationFollow;
    await openConversation(page, `chat-${size}`);
    // WebKit fires the opening scroll-to-end's scroll event late; let it land before counting.
    await page.evaluate(frames);
    const counts = await most(page, 5, "kindConversation.append()");
    expect(counts.layoutReads).toBeLessThanOrEqual(limit.layoutReads);
  });

  test(`a streamed chunk after ${size} markdown blocks`, async ({ page }) => {
    const limit = BUDGETS.markdownStream;
    await page.goto("/?c=markdown&case=stream");
    await expect(page.locator('[data-slot="kind-markdown"]')).toBeAttached();
    await page.evaluate((blocks) => {
      const paragraphs = Array.from({ length: blocks }, (_, i) => `Paragraph ${i}.\n\n`);
      (window as unknown as Fixture).kindMarkdown.append(paragraphs.join(""));
    }, size);
    const counts = await most(page, 20, 'kindMarkdown.append(" word")');
    const parses = await page.evaluate(() =>
      Math.max(
        ...(window as unknown as Fixture).kindMarkdown.records.slice(-20).map((record) => record.parses),
      ),
    );
    expect(parses).toBeLessThanOrEqual(limit.parses);
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
  });

  test(`streamed input in one of ${size} tools`, async ({ page }) => {
    const limit = BUDGETS.toolStream;
    await page.goto(`/?c=tool&case=many-${size}`);
    await expect(page.locator("#tool-0")).toHaveAttribute("data-open", "");
    // A step drops `data-mounting` in its second frame; stream once it's at rest.
    await expect(page.locator("[data-mounting]")).toHaveCount(0);
    const counts = await most(
      page,
      20,
      `kindTool.setCall("tool-0", { input: { state: "streaming", value: { query: "q".repeat(window.kindChunk = (window.kindChunk ?? 0) + 1) } } })`,
    );
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
  });
}

// Restoring a saved place renders the rows around it, whatever the conversation's length: the virtualizer places the
// row from its sizes, and the offset within it is one write.
for (const rows of [50, 1000]) {
  test(`restoring a position in a ${rows}-row conversation`, async ({ page }) => {
    const limit = BUDGETS.conversationRestore;
    await page.goto(`/?c=conversation&case=restore&rows=${rows}`);
    await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
    const viewport = page.locator('[data-slot="kind-conversation-viewport"]');
    const scroll = (to: "middle" | "top") =>
      viewport.evaluate(async (el, at) => {
        el.scrollTop = at === "top" ? 0 : Math.round((el.scrollHeight - el.clientHeight) / 2) + 13;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }, to);
    const shownTop = (id: string) =>
      viewport.evaluate(
        (el, message) =>
          (el.querySelector(`[data-message="${message}"]`) as HTMLElement).getBoundingClientRect().top -
          el.getBoundingClientRect().top,
        id,
      );
    await scroll("middle");
    const position = await page.evaluate(() => (window as unknown as Restore).kindRestore.position());
    if (!position) throw new Error("no position");
    const before = await shownTop(position.key);
    await scroll("top");
    await page.evaluate(quiet);
    await page.evaluate(() => (window as unknown as Fixture).kindCounts.reset());
    await page.evaluate((at) => (window as unknown as Restore).kindRestore.restore(at), position);
    await page.evaluate(quiet);
    const counts = await page.evaluate(() => (window as unknown as Fixture).kindCounts.read());
    expect(Math.abs((await shownTop(position.key)) - before)).toBeLessThanOrEqual(1);
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
    expect(counts.layoutReads).toBeLessThanOrEqual(limit.layoutReads);
  });
}

// A chunk the AI SDK chat streams costs the same after 10 messages as after 1,000: the binding maps the last message
// again and keeps every earlier one, so only the last row's parts render. With `group`, each earlier turn keeps its
// summary, so its folded Step Group doesn't render either; with `branches`, each earlier row keeps its toolbar.
for (const variant of [10, 1000].flatMap((size) => [
  `history-${size}`,
  `grouped-history-${size}`,
  `branches-history-${size}`,
])) {
  test(`a streamed chunk in an AI SDK chat of ${variant}`, async ({ page }) => {
    const limit = BUDGETS.aiChatChunk;
    await page.goto(`/?c=ai-sdk-chat&case=${variant}`);
    const prompt = page.getByRole("textbox", { name: "Prompt" });
    await prompt.fill("endless");
    await prompt.press("Enter");
    const answer = page.getByRole("article", { name: "Assistant message" }).last();
    await expect(answer).toContainText("Thinking about");
    // The new row's entrance ends before counting; the edge fades run on a scroll timeline, which never ends.
    await page.waitForFunction(() =>
      document.getAnimations().every((animation) => animation.timeline !== document.timeline),
    );
    const counts = await most(page, 20, 'kindAiChat.push(" word")');
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
  });
}

// A virtualized AI SDK chat mounts the rows in view, the virtualizer's overscan on each side and the rows it keeps
// (the newest, which streams), whatever its length: its DOM at 1,000 messages is the size it is at 50.
test("mounting an AI SDK chat of 50 and of 1,000 messages", async ({ page }) => {
  const limit = BUDGETS.aiChatMount;
  const nodes: number[] = [];
  for (const size of [50, 1000]) {
    await page.goto(`/?c=ai-sdk-chat&case=grouped-history-${size}`);
    const conversation = page.locator('[data-slot="kind-conversation"]');
    await expect(conversation).toHaveAttribute("data-following", "");
    await expect(page.locator('[data-slot="kind-conversation-row"]').last()).toBeInViewport();
    await page.evaluate(frames);
    const mounted = await conversation.evaluate((el) => {
      const view = (
        el.querySelector('[data-slot="kind-conversation-viewport"]') as HTMLElement
      ).getBoundingClientRect();
      const rows = [...el.querySelectorAll('[data-slot="kind-conversation-row"]')];
      const inView = rows.filter((row) => {
        const box = row.getBoundingClientRect();
        return box.bottom > view.top && box.top < view.bottom;
      }).length;
      return { rows: rows.length, inView, nodes: el.querySelectorAll("*").length };
    });
    // Overscan is 4 rows each side; the newest row is kept.
    expect(mounted.rows).toBeLessThanOrEqual(mounted.inView + 2 * 4 + limit.kept);
    nodes.push(mounted.nodes);
  }
  expect(nodes[1]).toBeLessThanOrEqual((nodes[0] as number) * 1.1);
});

// Count each style visit, including repeat visits to the same element. Timings are diagnostic only.
const coldStyleLimits = {
  react: { mount: 250_000, scroll: 1_050_000 },
  web: { mount: 250_000, scroll: 975_000 },
  vue: { mount: 120_000, scroll: 1_100_000 },
  svelte: { mount: 155_000, scroll: 885_000 },
  solid: { mount: 155_000, scroll: 885_000 },
};

test("cold render of a heavy thread", async ({ page, browserName }, testInfo) => {
  test.skip(process.env.KIND_COLD_RENDER !== "1", "Requires production fixture builds");
  test.skip(browserName !== "chromium", "CDP style recalculation metrics require Chromium");
  test.setTimeout(60_000);
  const trace = process.env.KIND_COLD_TRACE === "1";
  const client = await page.context().newCDPSession(page);
  const stopTrace = await startTrace(client, trace);
  let capture: Buffer;
  let timings: { mountMs: number; scrollMs: number; medianFrameMs: number; worstFrameMs: number };
  try {
    await page.goto("/?c=ai-sdk-chat&case=grouped-heavy-thread", { waitUntil: "commit" });
    const mounted = await page.waitForFunction(() => {
      const viewport = document.querySelector('[data-slot="kind-conversation-viewport"][data-following]');
      const headings = viewport?.querySelectorAll("h2");
      if (
        viewport &&
        viewport.scrollTop > 0 &&
        headings?.[headings.length - 1]?.textContent === "Feature 11 review"
      ) {
        return performance.mark("heavy-thread-mounted").startTime;
      }
      return 0;
    });
    const mountMs = await mounted.jsonValue();
    const viewport = page.locator('[data-slot="kind-conversation-viewport"]');
    const stats = await viewport.evaluate(async (el) => {
      const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
      let previous = await nextFrame();
      performance.mark("heavy-thread-scroll-start");
      const scrollStart = previous;
      const frameTimes: number[] = [];
      const step = el.clientHeight * 0.75;
      for (let index = 0; index < 120 && el.scrollTop > 1; index++) {
        el.scrollTop -= step;
        for (let frame = 0; frame < 3; frame++) {
          const now = await nextFrame();
          frameTimes.push(now - previous);
          previous = now;
        }
      }
      performance.mark("heavy-thread-scroll-end");
      frameTimes.sort((a, b) => a - b);
      return {
        scrollMs: previous - scrollStart,
        medianFrameMs: frameTimes[Math.floor(frameTimes.length / 2)] ?? 0,
        worstFrameMs: frameTimes.at(-1) ?? 0,
        scrollTop: el.scrollTop,
      };
    });
    timings = { mountMs, ...stats };
    expect(stats.scrollTop).toBeLessThanOrEqual(1);
    await expect(viewport.getByRole("heading", { name: "Feature 1 review" })).toBeVisible();
  } finally {
    try {
      capture = await stopTrace(trace ? testInfo.outputPath("chromium-cold-thread.json") : undefined);
    } finally {
      await client.detach();
    }
  }
  const style = coldStyleVisits(capture);
  console.log(`${testInfo.project.name} ${JSON.stringify({ ...timings, ...style })}`);
  const limit = coldStyleLimits[layerOf(testInfo)];
  expect(style.mountStyleVisits).toBeGreaterThan(0);
  expect(style.mountStyleVisits).toBeLessThanOrEqual(limit.mount);
  expect(style.scrollStyleVisits).toBeGreaterThan(0);
  expect(style.scrollStyleVisits).toBeLessThanOrEqual(limit.scroll);
});

// Scrolling a long chat renders only the rows that come into view: rows still in view keep their objects, so none
// of them renders again, and the layout it reads is the virtualizer's and the stick to bottom's.
test("scrolling an AI SDK chat of 1,000 messages", async ({ page }) => {
  const limit = BUDGETS.aiChatScroll;
  await page.goto("/?c=ai-sdk-chat&case=grouped-history-1000");
  const viewport = page.locator('[data-slot="kind-conversation-viewport"]');
  await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
  // Ten rows up from the end, then one wheel step.
  await viewport.evaluate(async (el) => {
    el.scrollTop -= 700;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.evaluate(quiet);
  const counts = await most(
    page,
    3,
    `document.querySelector('[data-slot="kind-conversation-viewport"]').scrollTop -= 100`,
  );
  expect(counts.writes).toBeLessThanOrEqual(limit.writes);
  expect(counts.renders).toBeLessThanOrEqual(limit.renders);
  expect(counts.notified).toBeLessThanOrEqual(limit.notified);
  expect(counts.layoutReads).toBeLessThanOrEqual(limit.layoutReads);
});

// Switching back to a long chat brings back the reader's place: the rows around it render, measured from the sizes
// the chat kept, within 2 frames and 1px, whatever the chat's length.
for (const size of [50, 1000]) {
  test(`switching back to an AI SDK chat of ${size} messages`, async ({ page }) => {
    const limit = BUDGETS.aiChatSwitch;
    await page.goto(`/?c=ai-sdk-chat-threads&case=many-${size}`);
    const cell = (title: string) => page.getByRole("gridcell", { name: new RegExp(`^${title}`) });
    const conversation = page.locator('[data-slot="kind-conversation"]');
    await cell("Fix sign in").click();
    await expect(conversation).toHaveAttribute("data-following", "");
    // Partway up the chat, then to the other chat.
    const shown = await page.locator('[data-slot="kind-conversation-viewport"]').evaluate(async (el) => {
      el.scrollTop = Math.round((el.scrollHeight - el.clientHeight) / 2) + 17;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const top = el.getBoundingClientRect().top;
      const row = [...el.querySelectorAll('[data-slot="kind-conversation-row"]')]
        .map((each) => ({ text: each.textContent, at: each.getBoundingClientRect() }))
        .sort((a, b) => a.at.top - b.at.top)
        .find(({ at }) => at.bottom > top) as { text: string; at: DOMRect };
      return { text: row.text, top: row.at.top - top };
    });
    await cell("Plan the launch").click();
    await expect(conversation).toHaveAttribute("data-following", "");
    await page.evaluate(quiet);
    await page.evaluate(() => (window as unknown as Fixture).kindCounts.reset());
    // Frames from the press until the row is back in place.
    const frameCount = await page.evaluate(async (row) => {
      const cellEl = [...document.querySelectorAll('[role="gridcell"]')].find((each) =>
        each.textContent?.startsWith("Fix sign in"),
      ) as HTMLElement;
      ((cellEl.querySelector("a, button, [tabindex]") as HTMLElement | null) ?? cellEl).click();
      for (let frame = 1; frame <= 60; frame++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const view = document.querySelector('[data-slot="kind-conversation-viewport"]') as HTMLElement;
        const top = view.getBoundingClientRect().top;
        // In place by geometry: a Web row's text fills in over the next frames as its parts connect.
        const match = [...view.querySelectorAll('[data-slot="kind-conversation-row"]')].find(
          (each) => Math.abs(each.getBoundingClientRect().top - top - row.top) <= 1,
        );
        if (match) return frame;
      }
      return Number.POSITIVE_INFINITY;
    }, shown);
    const counts = await page.evaluate(() => (window as unknown as Fixture).kindCounts.read());
    expect(frameCount).toBeLessThanOrEqual(limit.frames);
    // The row in place is the one the reader left.
    await expect
      .poll(() =>
        page.locator('[data-slot="kind-conversation-viewport"]').evaluate((el, row) => {
          const top = el.getBoundingClientRect().top;
          return [...el.querySelectorAll('[data-slot="kind-conversation-row"]')].some(
            (each) =>
              each.textContent === row.text &&
              Math.abs(each.getBoundingClientRect().top - top - row.top) <= 1,
          );
        }, shown),
      )
      .toBe(true);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
  });
}

// Typing in find over a long chat costs the same at 1,000 messages as at 5,000: the search reads each message's text
// once, and only the marks and the rows in view change.
for (const size of [1000, 5000]) {
  test(`typing a character in find over an AI SDK chat of ${size} messages`, async ({ page }) => {
    const limit = BUDGETS.aiChatFind;
    await page.goto(`/?c=ai-sdk-chat&case=history-${size}`);
    await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
    await page.keyboard.press("ControlOrMeta+f");
    const field = page.getByRole("search", { name: "Search in conversation" }).getByRole("searchbox");
    await expect(field).toBeFocused();
    // "flak" jumps to the one message that says "flaky", 900 rows up, and Jump to latest enters: its transition
    // ends about 20 frames later with writes of its own, which a slow machine counted against "y".
    await field.pressSequentially("flak");
    await page.evaluate(quiet);
    await page.evaluate(() => (window as unknown as Fixture).kindCounts.reset());
    await field.press("y");
    await page.evaluate(frames);
    const counts = await page.evaluate(() => (window as unknown as Fixture).kindCounts.read());
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
    expect(counts.layoutReads).toBeLessThanOrEqual(limit.layoutReads);
  });
}

// A chunk that lengthens the last line, and one that starts a new line, cost the same at 10 lines as at 1,000: only
// the line parts the chunk changed render, and the lines in view are drawn, not the output.
for (const lines of [10, 1000]) {
  const openTerminal = async (page: Page) => {
    await page.goto(`/?c=terminal&case=stream-${lines}`);
    await expect(page.locator('[data-slot="kind-terminal-viewport"]')).toHaveAttribute("data-following", "");
    await expect(page.locator("[data-mounting]")).toHaveCount(0);
  };

  test(`a chunk on the last of ${lines} terminal lines`, async ({ page }) => {
    const limit = BUDGETS.terminalChunk;
    await openTerminal(page);
    const counts = await most(page, 20, 'kindTerminal.append("stream", " \\x1b[32mok\\x1b[0m")');
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
    expect(counts.layoutReads).toBeLessThanOrEqual(limit.layoutReads);
  });

  test(`a new line after ${lines} terminal lines`, async ({ page }) => {
    const limit = BUDGETS.terminalLine;
    await openTerminal(page);
    const counts = await most(page, 20, 'kindTerminal.append("stream", "\\nnext line")');
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
    expect(counts.layoutReads).toBeLessThanOrEqual(limit.layoutReads);
  });
}

// A streamed line costs the same in a file of 1,000 lines as in one of 20,000: the new row renders, and its file's
// table, not the rows before it.
for (const lines of [10, 1000, 20000]) {
  test(`a streamed line after ${lines} diff lines`, async ({ page }) => {
    const limit = lines > 400 ? BUDGETS.diffStreamLong : BUDGETS.diffStream;
    await page.goto(`/?c=diff&case=budget&lines=${lines}`);
    await expect(page.locator('[data-slot="kind-diff-line"]').first()).toBeVisible();
    const counts = await most(page, 20, "kindDiffStream()");
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
    expect(counts.layoutReads).toBeLessThanOrEqual(limit.layoutReads);
  });
}

// Change Review mounts only the selected file's Diff, so moving to the next file and Keep all cost the same with 5
// files as with 50: the old file's parts leave, the new one's render, and the list re-renders two rows.
for (const files of [5, 50]) {
  const openReview = async (page: Page) => {
    await page.goto(`/?c=change-review&case=budget&files=${files}`);
    await expect(page.locator('[data-slot$="diff-line"]').first()).toBeVisible();
    await expect(page.locator("[data-mounting]")).toHaveCount(0);
  };
  const next = `document.querySelector('[data-change-review-part="root"]').dispatchEvent(new KeyboardEvent("keydown", { key: "]", bubbles: true }))`;

  test(`selecting the next of ${files} files in Change Review`, async ({ page }) => {
    const limit = BUDGETS.changeReviewSelect;
    await openReview(page);
    const counts = await most(page, 4, next);
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
    expect(counts.layoutReads).toBeLessThanOrEqual(limit.layoutReads);
  });

  test(`Keep all over ${files} files in Change Review`, async ({ page }) => {
    const limit = BUDGETS.changeReviewKeepAll;
    await openReview(page);
    const keepAll = `document.querySelector('[data-slot$="diff-keep-all"] button, button[data-slot$="diff-keep-all"]').click()`;
    const counts = await most(page, 1, keepAll);
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
  });
}

// Playback that moves to the next word or segment, and a search, cost the same at 100 segments as at 5,000: playback
// writes its marks without a render, following it mounts the one segment it scrolls into view, and a search renders
// only the segments in view.
for (const segments of [100, 5000]) {
  const openTranscript = async (page: Page) => {
    await page.goto(`/?c=transcript&case=many-${segments}`);
    await expect(page.locator('[data-slot="kind-transcript-segment"]').first()).toBeVisible();
    await expect(page.locator("[data-mounting]")).toHaveCount(0);
  };
  const budget = (counts: Counts, limit: Counts) => {
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
    expect(counts.layoutReads).toBeLessThanOrEqual(limit.layoutReads);
  };

  test(`playback moving to the next word among ${segments} segments`, async ({ page }) => {
    const limit = BUDGETS.transcriptWord;
    await openTranscript(page);
    // Each segment's words run from its start for about 6 s, a word every 0.7 s or so.
    const counts = await most(
      page,
      20,
      'kindTranscript.set("many", { currentTime: 20 + ((window.kindStep = (window.kindStep ?? 0) + 1) % 8) * 0.7 })',
    );
    budget(counts, limit);
  });

  test(`playback moving to the next of ${segments} segments`, async ({ page }) => {
    const limit = BUDGETS.transcriptSegment;
    await openTranscript(page);
    const counts = await most(
      page,
      20,
      'kindTranscript.set("many", { currentTime: (window.kindStep = (window.kindStep ?? 0) + 1) * 10 + 0.1 })',
    );
    budget(counts, limit);
  });

  test(`a search over ${segments} segments`, async ({ page }) => {
    const limit = BUDGETS.transcriptSearch;
    await openTranscript(page);
    const counts = await most(
      page,
      20,
      'kindTranscript.set("many", { query: ["rollout", "agenda", "follow", ""][(window.kindStep = (window.kindStep ?? 0) + 1) % 4] })',
    );
    budget(counts, limit);
  });
}

// Adding a chip renders the new chip and the parts around the list, not every chip: at 10 chips as at 200.
for (const chips of [10, 200]) {
  test(`adding a chip among ${chips}`, async ({ page }) => {
    const limit = BUDGETS.contextChip;
    await page.goto(`/?c=context-bar&case=many-${chips}`);
    await expect(page.locator('[data-context-bar-part="overflow"]')).toHaveText(`+${chips - 2}`);
    const counts = await most(page, 5, "kindContext.add()");
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
    expect(counts.layoutReads).toBeLessThanOrEqual(limit.layoutReads);
  });
}

// An arrow key and a typed character cost the same at 200 models as at 5,000: only the rows near view render.
for (const models of [200, 5000]) {
  const openModels = async (page: Page) => {
    await page.goto(`/?c=model-selector&case=large&models=${models}`);
    await page.locator('[data-slot="kind-model-selector-trigger"]').click();
    await expect(page.locator('[data-picker-part="content"] [data-highlighted]')).toBeInViewport();
    await expect(page.locator("[data-starting-style]")).toHaveCount(0);
  };
  const press = async (page: Page, times: number, keys: (run: number) => string) => {
    const all: Counts[] = [];
    for (let run = 0; run < times; run++) {
      await page.evaluate(() => (window as unknown as Fixture).kindCounts.reset());
      await page.keyboard.press(keys(run));
      await page.evaluate(frames);
      all.push(await page.evaluate(() => (window as unknown as Fixture).kindCounts.read()));
    }
    const max = (key: keyof Counts) => Math.max(...all.map((counts) => counts[key]));
    return { writes: max("writes"), renders: max("renders"), notified: max("notified") };
  };

  test(`moving down a list of ${models} models`, async ({ page }) => {
    const limit = BUDGETS.modelMove;
    await openModels(page);
    const counts = await press(page, 12, () => "ArrowDown");
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
  });

  test(`typing a search over ${models} models`, async ({ page }) => {
    const limit = BUDGETS.modelSearch;
    await openModels(page);
    const counts = await press(page, 6, (run) => "model ".charAt(run) || "1");
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
  });
}

// Wave 6 markers (AGENTS.md "Wave 6 shared-file markers"): each task adds its tests right below its own line.

// wave-6-task-2: Thread List

// Selecting, pinning and loading more reach the rows they change and the rows in view, at 10 threads as at 1,000.
const THREAD_ACTIONS = {
  threadSelect: `kindThreadList.setValue((window.kindSelected = window.kindSelected === "m3" ? "m1" : "m3"))`,
  threadPin: `kindThreadList.setThreads((threads) =>
    threads.map((thread) => (thread.id === "m5" ? { ...thread, pinned: !thread.pinned } : thread)))`,
  threadAppend: `kindThreadList.setThreads((threads) => [...threads, ...kindThreadList.manyThreads(20, threads.length)])`,
} as const;
for (const threads of ["ten", "thousand"])
  for (const [name, action] of Object.entries(THREAD_ACTIONS) as [keyof typeof THREAD_ACTIONS, string][])
    test(`${name} among ${threads} threads`, async ({ page }) => {
      const limit = BUDGETS[name];
      await page.goto(`/?c=thread-list&case=${threads}`);
      await expect(page.getByRole("link", { name: "Thread 1", exact: true })).toBeVisible();
      // Rows drop `data-mounting` in their second frame; measure once they're at rest.
      await expect(page.locator("[data-mounting]")).toHaveCount(0);
      const counts = await most(page, 4, action);
      expect(counts.writes).toBeLessThanOrEqual(limit.writes);
      expect(counts.renders).toBeLessThanOrEqual(limit.renders);
      expect(counts.notified).toBeLessThanOrEqual(limit.notified);
      expect(counts.layoutReads).toBeLessThanOrEqual(limit.layoutReads);
    });

// wave-6-task-11: Conversation Search

// Typing a character re-renders the marks it moves and the rows in view, not the messages: at 100 as at 5,000.
for (const messages of [100, 5000]) {
  test(`typing a character in a search over ${messages} messages`, async ({ page }) => {
    const limit = BUDGETS.conversationSearchType;
    await page.goto(`/?c=conversation-search&case=many-${messages}`);
    await expect(page.locator('[data-slot="kind-conversation-row"]').first()).toBeVisible();
    await page.evaluate(() =>
      (window as unknown as { kindSearch: { set(query: string): void } }).kindSearch.set("r"),
    );
    await expect(page.locator('[data-slot="kind-conversation-search-count"]')).not.toHaveText("");
    const counts = await most(
      page,
      20,
      'kindSearch.set(["re", "r", "ro", "r"][(window.kindStep = (window.kindStep ?? 0) + 1) % 4])',
    );
    const marks = await page.locator('[data-slot="kind-conversation-mark"]').count();
    expect(marks).toBeLessThanOrEqual(120);
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
    expect(counts.layoutReads).toBeLessThanOrEqual(limit.layoutReads);
  });
}

test("mounting and unmounting a conversation leaves no nodes or listeners behind", async ({
  page,
  browserName,
}) => {
  const limit = BUDGETS.remount;
  test.skip(browserName !== "chromium", "DOM and listener counters come from CDP, which only Chromium has");
  await openConversation(page, "remount");
  const cdp = await page.context().newCDPSession(page);
  // One collection leaves DOM nodes that only the next frees, across the JS and DOM heaps.
  const counters = async () => {
    for (let i = 0; i < 3; i++) await cdp.send("HeapProfiler.collectGarbage");
    return cdp.send("Memory.getDOMCounters");
  };
  const remount = (times: number) =>
    page.evaluate(async (times) => {
      const { kindRemount } = window as unknown as Fixture;
      for (let i = 0; i < times * 2; i++) {
        kindRemount();
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }
    }, times);
  await remount(3);
  const before = await counters();
  await remount(20);
  const after = await counters();
  expect(after.nodes - before.nodes).toBeLessThanOrEqual(limit.nodes);
  expect(after.jsEventListeners - before.jsEventListeners).toBeLessThanOrEqual(limit.listeners);
});

// UI SDK writes one value of a windowed append twice, unchanged: remove a layer once its gap is fixed.
const WINDOWED_WRITE_GAP: Partial<Record<ReturnType<typeof layerOf>, string>> = {
  svelte: "`@ui-sdk/svelte` writes the body's `style` again (its `styleFor` gap, AGENTS.md).",
  solid: "`@ui-sdk/solid` writes the table's `aria-rowcount` again (its part `attrs` memo gap, AGENTS.md).",
};

// A streamed row renders only itself: unwindowed after 10 rows, windowed after 1,000, where the rows before it never
// render and the window keeps its rows.
for (const rows of [10, 1000]) {
  test(`a streamed row after ${rows} data table rows`, async ({ page }) => {
    const limit = rows === 1000 ? BUDGETS.dataTableWindowedRow : BUDGETS.dataTableRow;
    await page.goto(`/?c=data-table&case=stream-${rows}`);
    if (rows === 1000) {
      await expect(page.locator("#stream table")).toHaveAttribute("aria-rowcount", "1001");
      // Row windowing loads lazily and replaces the first 16 rows with its own window.
      await expect(page.locator("#stream tbody tr")).not.toHaveCount(16);
    } else await expect(page.locator("#stream tbody tr")).toHaveCount(rows);
    // The rows just mounted: the window measures them, and the Scroll Area updates, in the next frame.
    await page.evaluate(frames);
    const counts = await most(page, 20, 'kindTable.append("stream")');
    const detail = JSON.stringify(counts);
    const gap = rows === 1000 ? WINDOWED_WRITE_GAP[layerOf(test.info())] : undefined;
    // Exactly one write over: more is a regression, and the limit alone once UI SDK fixes the gap.
    if (gap) expect.soft(counts.writes, `${gap} ${detail}`).toBe(limit.writes + 1);
    else expect.soft(counts.writes, detail).toBeLessThanOrEqual(limit.writes);
    expect.soft(counts.renders, detail).toBeLessThanOrEqual(limit.renders);
    expect.soft(counts.notified, detail).toBeLessThanOrEqual(limit.notified);
    expect(counts.layoutReads, detail).toBeLessThanOrEqual(limit.layoutReads);
  });
}

// Generative UI: an `updateDataModel` reaches only the nodes bound to the path it changed.
for (const size of SIZES) {
  test(`a data update among ${size} generated rows`, async ({ page }) => {
    const limit = BUDGETS.genuiDataUpdate;
    await page.goto(`/?c=genui&case=rows&n=${size}`);
    await expect(page.locator('[data-slot="kind-surface-text"]')).toHaveCount(size * 2);
    const counts = await most(
      page,
      10,
      "kindGenui.update(3, `Changed ${(window.kindStep = (window.kindStep ?? 0) + 1)}`)",
    );
    expect(counts.writes).toBeLessThanOrEqual(limit.writes);
    expect(counts.renders).toBeLessThanOrEqual(limit.renders);
    expect(counts.notified).toBeLessThanOrEqual(limit.notified);
    expect(counts.layoutReads).toBeLessThanOrEqual(limit.layoutReads);
  });
}
