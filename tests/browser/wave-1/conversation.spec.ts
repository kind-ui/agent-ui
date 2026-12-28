import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";
import { isWebElements, layerOf } from "../layer.js";

type Fixture = {
  kindConversation: {
    append(n?: number): void;
    prepend(n?: number): void;
    stream(chunk: string): void;
    remove(n?: number): void;
    visibleRange(): { first: { key: string }; last: { key: string } } | null;
  };
};

const act = (page: Page, action: string) =>
  page.evaluate(
    (name) =>
      (window as unknown as { agent: { act(input: unknown): Promise<unknown> } }).agent.act({
        steps: [{ ref: "Conversation", action: name }],
      }),
    action,
  );

const open = async (page: Page, name = "chat") => {
  await page.goto(`/?c=conversation&case=${name}`);
  await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
};
const call = <K extends keyof Fixture["kindConversation"]>(page: Page, method: K, arg?: number | string) =>
  page.evaluate(
    ([m, a]) =>
      (window as unknown as Fixture).kindConversation[m](a as never) as ReturnType<
        Fixture["kindConversation"][K]
      >,
    [method, arg] as const,
  );
const viewport = (page: Page) => page.locator('[data-slot="kind-conversation-viewport"]');
const jump = (page: Page) => page.getByRole("button", { name: /^Jump to latest/ });
const distanceFromEnd = (page: Page) =>
  viewport(page).evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);
const scrollTop = (page: Page) => viewport(page).evaluate((el) => el.scrollTop);
const scrollUp = async (page: Page, by: number) => {
  await viewport(page).hover();
  await page.mouse.wheel(0, -by);
  await expect(page.locator('[data-slot="kind-conversation"]')).not.toHaveAttribute("data-following");
  // Firefox scrolls a wheel smoothly, so wait for the whole distance before the next scroll.
  await expect.poll(() => distanceFromEnd(page)).toBeGreaterThanOrEqual(by - 1);
};
const atEnd = async (page: Page) => expect.poll(() => distanceFromEnd(page)).toBeLessThanOrEqual(1);
// One rendered frame between chunks: a replayed stream, with no timers.
const nextFrame = (locator: Locator) =>
  locator.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );

test("starts at the end and follows appended messages", async ({ page }) => {
  await open(page);
  await atEnd(page);
  await call(page, "append", 3);
  await atEnd(page);
  await expect(jump(page)).toHaveCount(0);
});

test("jump follows a host-owned scroller without a Conversation root", async ({ page }, testInfo) => {
  test.skip(!["react", "web"].includes(layerOf(testInfo)), "The host-scroller fixture is in React and Web.");
  await page.goto("/?c=conversation&case=host-scroller");
  const host = page.locator("[data-host-scroller]");
  const distance = () => host.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);
  await expect.poll(distance).toBeLessThanOrEqual(1);
  await host.hover();
  await page.mouse.wheel(0, -180);
  await expect.poll(distance).toBeGreaterThan(24);
  await page.getByRole("button", { name: "Append" }).click();
  await expect(jump(page)).toHaveText("1 new message");
  await jump(page).focus();
  await page.keyboard.press("Enter");
  await expect.poll(distance).toBeLessThanOrEqual(1);
  await expect(jump(page)).toBeHidden();
  await expect(host).toBeFocused();
  await expect(host).toHaveCSS("overflow-anchor", "none");
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(host).toHaveCSS("overflow-anchor", "auto");
});

test("keeps virtual rows covered by the native selection until it clears", async ({ page }) => {
  await open(page, "virtual");
  await atEnd(page);
  const selected = page.locator('[data-message="m996"], [data-message="m997"], [data-message="m998"]');
  await expect(selected).toHaveCount(3);
  await selected.evaluateAll(([first, , last]) => {
    if (!first || !last) throw new Error("The selection endpoints must be rendered");
    const range = document.createRange();
    range.setStart(first, 0);
    range.setEnd(last, last.childNodes.length);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  });
  await expect(viewport(page)).not.toHaveAttribute("data-following");
  await viewport(page).evaluate((el) => el.scrollTo(0, el.scrollHeight / 2));
  await expect(page.locator('[data-message="m500"]')).toBeAttached();
  await expect(selected).toHaveCount(3);
  await expect.poll(() => page.evaluate(() => String(window.getSelection()))).not.toBe("");
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  await expect(selected).toHaveCount(0);
});

test("dragging a text selection past the viewport edge scrolls and extends it", async ({ page }) => {
  await open(page, "virtual");
  await atEnd(page);
  const start = await page.locator('[data-message="m998"]').evaluate((el) => {
    const range = el.ownerDocument.createRange();
    range.selectNodeContents(el);
    return range.getBoundingClientRect().toJSON() as DOMRect;
  });
  const view = await viewport(page).boundingBox();
  if (!view) throw new Error("Conversation viewport is not visible");
  await page.mouse.move(start.x + 10, start.y + start.height / 2);
  await page.mouse.down();
  try {
    await page.mouse.move(start.x + 10, view.y - 5, { steps: 12 });
    await expect.poll(() => distanceFromEnd(page)).toBeGreaterThan(view.height);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const node = window.getSelection()?.focusNode;
          const el = node instanceof Element ? node : node?.parentElement;
          return Number(el?.closest("[data-message]")?.getAttribute("data-message")?.slice(1));
        }),
      )
      .toBeLessThan(990);
  } finally {
    await page.mouse.up();
  }
});

test("clearing a selection at the live edge restores following", async ({ page }) => {
  await open(page, "virtual");
  await atEnd(page);
  await page.locator('[data-message="m998"]').evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    window.getSelection()?.addRange(range);
  });
  await expect(viewport(page)).not.toHaveAttribute("data-following");
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  await expect(viewport(page)).toHaveAttribute("data-following", "");
  await call(page, "append", 3);
  await atEnd(page);
});

const selectRow = (page: Page, message: string) =>
  page.locator(`[data-message="${message}"]`).evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    return String(window.getSelection());
  });

test("clearing a selection follows again after messages arrived below it", async ({ page }) => {
  await open(page, "virtual");
  await atEnd(page);
  await selectRow(page, "m998");
  await expect(viewport(page)).not.toHaveAttribute("data-following");
  await call(page, "append", 3);
  await expect.poll(() => distanceFromEnd(page)).toBeGreaterThan(1);
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  await expect(viewport(page)).toHaveAttribute("data-following", "");
  await atEnd(page);
});

test("scrolling while a selection is held keeps the reader's place after it clears", async ({ page }) => {
  await open(page, "virtual");
  await atEnd(page);
  await selectRow(page, "m998");
  await call(page, "append", 3);
  await viewport(page).hover();
  await page.mouse.wheel(0, -300);
  await expect.poll(() => distanceFromEnd(page)).toBeGreaterThan(300);
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  await expect(viewport(page)).not.toHaveAttribute("data-following");
  await expect.poll(() => distanceFromEnd(page)).toBeGreaterThan(300);
});

test("a selection in a row that draws again comes back instead of clearing", async ({ page }) => {
  await open(page, "virtual");
  await atEnd(page);
  const text = await selectRow(page, "m998");
  expect(text).not.toBe("");
  // As a streaming answer's Markdown does: the selected nodes leave, and the browser collapses the selection.
  await page
    .locator('[data-message="m998"]')
    .evaluate((el) => el.replaceChildren(...[...el.childNodes].map((node) => node.cloneNode(true))));
  await expect.poll(() => page.evaluate(() => String(window.getSelection()))).toBe(text);
  await expect(viewport(page)).not.toHaveAttribute("data-following");
});

test("the turn rail moves focus without scrolling the conversation until a mark is pressed", async ({
  page,
}) => {
  await open(page, "turns-virtual");
  await atEnd(page);
  const rail = page.getByRole("group", { name: "Conversation turns" });
  const first = rail.getByRole("button", { name: "Turn 1" });
  const second = rail.getByRole("button", { name: "Turn 2" });
  const third = rail.getByRole("button", { name: "Turn 3" });
  await first.focus();
  await first.press("End");
  await expect(third).toBeFocused();
  await third.press("ArrowUp");
  await expect(second).toBeFocused();
  await atEnd(page);
  await second.press("Enter");
  await expect(page.locator('[data-message="m500"]')).toBeInViewport();
  await expect(second).toBeFocused();
});

test("the turn rail is a short stack of ticks centered at the edge, marking the turn in view", async ({
  page,
}) => {
  await open(page, "turns-virtual");
  await atEnd(page);
  const rail = page.getByRole("group", { name: "Conversation turns" });
  const ticks = rail.getByRole("button");
  await expect(ticks.nth(2)).toHaveAttribute("aria-current", "true");
  const [box, view] = await Promise.all([
    rail.evaluate((el) => {
      const ticks = [...el.querySelectorAll("button")].map((tick) => tick.getBoundingClientRect());
      return { top: ticks[0]?.top ?? 0, bottom: ticks.at(-1)?.bottom ?? 0 };
    }),
    page
      .locator('[data-slot="kind-conversation-marks"]')
      .evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect),
  ]);
  expect(box.bottom - box.top).toBeLessThan(60);
  expect(Math.abs((box.top + box.bottom) / 2 - (view.top + view.bottom) / 2)).toBeLessThan(4);
  await ticks.nth(1).click();
  await expect(page.locator('[data-message="m500"]')).toBeInViewport();
  await expect(ticks.nth(1)).toHaveAttribute("aria-current", "true");
  await expect(ticks.nth(2)).not.toHaveAttribute("aria-current");
});

test("a turn tick previews its turn beside it on hover and keyboard focus", async ({ page }) => {
  await open(page, "turns-virtual");
  const rail = page.getByRole("group", { name: "Conversation turns" });
  const second = rail.getByRole("button", { name: "Turn 2" });
  const card = page.getByRole("tooltip");
  await second.hover();
  await expect(card).toContainText("How do I keep a chat scrolled to the newest reply?");
  await expect(card.locator("time")).toHaveAttribute("datetime", "2026-11-14T22:14:00Z");
  await expect(second).toHaveAttribute("aria-describedby", /.+/);
  const [tick, box] = await Promise.all([
    second.evaluate((el) => el.getBoundingClientRect().left),
    card.evaluate((el) => el.getBoundingClientRect().right),
  ]);
  expect(box).toBeLessThanOrEqual(tick);
  await page.mouse.move(0, 0);
  await expect(card).toHaveCount(0);
  await second.focus();
  await page.keyboard.press("ArrowDown");
  await expect(card).toContainText("And long histories?");
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
});

test("scrolling up shows the jump control with the new-message count and announces it", async ({ page }) => {
  await open(page);
  await atEnd(page);
  await scrollUp(page, 200);
  for (let i = 0; i < 3; i++) await call(page, "append");
  await expect(jump(page)).toHaveText("3 new messages");
  await expect(jump(page)).toHaveAccessibleName("Jump to latest, 3 new messages");
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.querySelectorAll("[aria-live]")].map((el) => el.textContent).join("|"),
      ),
    )
    .toContain("3 new messages");
});

test("the jump control scrolls to the end, resumes following and hides", async ({ page }) => {
  await open(page);
  await scrollUp(page, 200);
  await call(page, "append");
  await jump(page).click();
  await atEnd(page);
  await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
  await expect(jump(page)).toHaveCount(0);
  await call(page, "append");
  await atEnd(page);
});

test("removed messages never take the count below zero, and reaching the end resets it", async ({ page }) => {
  await open(page);
  await scrollUp(page, 200);
  await call(page, "append", 2);
  await expect(jump(page)).toHaveText("2 new messages");
  await call(page, "remove", 3);
  await expect(jump(page)).toHaveText("Jump to latest");
  await call(page, "append");
  await expect(jump(page)).toHaveText("1 new message");
  await viewport(page).evaluate((el) => el.scrollBy(0, el.scrollHeight));
  await expect(jump(page)).toHaveCount(0);
});

test("older messages added above keep the reader's place and aren't counted", async ({ page }) => {
  await open(page);
  await scrollUp(page, 200);
  const reading = page.locator(`[data-message="m28"]`);
  const before = await reading.evaluate((el) => el.getBoundingClientRect().top);
  await call(page, "prepend", 5);
  await expect(page.locator('[data-message="o0"]')).toBeAttached();
  await nextFrame(viewport(page));
  await expect.poll(() => reading.evaluate((el) => el.getBoundingClientRect().top)).toBeCloseTo(before, 0);
  await expect(jump(page)).toHaveText("Jump to latest");
  await call(page, "append");
  await expect(jump(page)).toHaveText("1 new message");
});

for (const name of ["turns", "turns-virtual"]) {
  test(`${name}: a sent message rises to the top and its answer streams below it, then is followed`, async ({
    page,
  }) => {
    await open(page, name);
    await atEnd(page);
    // The gap above it is the content's top padding, as at the start of the conversation.
    const top = () =>
      page.evaluate(() => {
        const rows = document.querySelectorAll('[data-slot="kind-conversation-row"]');
        const user = [...rows].filter((row) => row.querySelector("p")?.className.includes("rounded")).at(-1);
        const view = document.querySelector('[data-slot="kind-conversation-viewport"]');
        return Math.round(
          (user?.getBoundingClientRect().top ?? 0) - (view?.getBoundingClientRect().top ?? 0),
        );
      });
    await call(page, "append");
    await expect.poll(top).toBe(24);
    await call(page, "append");
    for (let i = 0; i < 3; i++) {
      await call(page, "stream", " and a few more streamed words");
      await nextFrame(viewport(page));
      expect(await top()).toBe(24);
    }
    await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
    await expect(jump(page)).toHaveCount(0);
    // Past the fold, the end is followed again and the sent message scrolls away.
    for (let i = 0; i < 12; i++) {
      await call(page, "stream", " and a few more streamed words".repeat(5));
      await nextFrame(viewport(page));
    }
    await atEnd(page);
    expect(await top()).toBeLessThan(0);
    await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
  });
}

test("scrolling up while a turn's answer is short lets go of it", async ({ page }) => {
  await open(page, "turns");
  await call(page, "append");
  await call(page, "append");
  await scrollUp(page, 120);
  const before = await scrollTop(page);
  for (let i = 0; i < 10; i++) {
    await call(page, "stream", " and a few more streamed words");
    await nextFrame(viewport(page));
  }
  expect(Math.abs((await scrollTop(page)) - before)).toBeLessThanOrEqual(1);
  await expect(jump(page)).toBeVisible();
});

test("nearing the top loads older messages, keeps the reader's place exactly, then says it's the beginning", async ({
  page,
}) => {
  type Earlier = { kindEarlier: { calls(): number; release(): void; append(): void } };
  const calls = () => page.evaluate(() => (window as unknown as Earlier).kindEarlier.calls());
  const release = () => page.evaluate(() => (window as unknown as Earlier).kindEarlier.release());
  const earlier = page.locator('[data-slot="kind-conversation-earlier"]');
  await page.goto("/?c=conversation&case=earlier");
  await atEnd(page);
  await expect(earlier).toHaveRole("status");
  expect(await calls()).toBe(0);

  await viewport(page).evaluate((el) => el.scrollTo(0, 0));
  await expect.poll(calls).toBe(1);
  await expect(earlier).toHaveText("Loading earlier messages");
  const reading = page.locator('[data-message="m0"]');
  const before = await reading.evaluate((el) => el.getBoundingClientRect().top);
  // A message that arrives at the end meanwhile is new, not older history.
  await page.evaluate(() => (window as unknown as Earlier).kindEarlier.append());
  await expect(jump(page)).toHaveText("1 new message");
  await release();
  await expect(page.locator('[data-message="o29"]')).toBeAttached();
  await expect.poll(() => reading.evaluate((el) => el.getBoundingClientRect().top)).toBeCloseTo(before, 0);
  await expect(earlier).toHaveText("");
  // Older messages aren't new ones.
  await expect(jump(page)).toHaveText("1 new message");

  await viewport(page).evaluate((el) => el.scrollTo(0, 0));
  await expect.poll(calls).toBe(2);
  await release();
  await expect(earlier).toHaveText("Beginning of conversation");
  await viewport(page).evaluate((el) => el.scrollTo(0, 0));
  await nextFrame(viewport(page));
  expect(await calls()).toBe(2);
});

test("streaming into the last row while scrolled up keeps the reader's place", async ({ page }) => {
  await open(page);
  await scrollUp(page, 200);
  const before = await scrollTop(page);
  for (let i = 0; i < 20; i++) {
    await call(page, "stream", " and a few more streamed words");
    await nextFrame(viewport(page));
  }
  expect(Math.abs((await scrollTop(page)) - before)).toBeLessThanOrEqual(1);
});

test("a replayed stream at the live edge causes no layout shift", async ({ page }) => {
  await open(page);
  await atEnd(page);
  await page.evaluate(() => {
    const shifts: number[] = [];
    Object.assign(window, { shifts });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        shifts.push((entry as PerformanceEntry & { value: number }).value);
    }).observe({ type: "layout-shift" });
  });
  const rows = page.locator('[data-slot="kind-conversation-row"]');
  const offsets = () =>
    rows.evaluateAll((els) => els.slice(0, -1).map((el) => (el as HTMLElement).offsetTop));
  const earlier = await offsets();
  await call(page, "append");
  for (let i = 0; i < 20; i++) {
    await call(page, "stream", " streamed");
    await nextFrame(viewport(page));
  }
  await atEnd(page);
  expect((await offsets()).slice(0, earlier.length)).toEqual(earlier);
  expect(await page.evaluate(() => (window as unknown as { shifts: number[] }).shifts)).toEqual([]);
});

test("new rows pop in once, on mount only", async ({ page }) => {
  await open(page);
  const rows = page.locator('[data-slot="kind-conversation-row"]');
  const animating = () => rows.evaluateAll((els) => els.filter((el) => el.getAnimations().length > 0).length);
  expect(await animating()).toBe(0);
  await call(page, "append");
  await expect.poll(() => rows.last().evaluate((el) => el.getAnimations().length)).toBeGreaterThan(0);
  await expect.poll(animating).toBe(0);
  await call(page, "stream", " more");
  await nextFrame(viewport(page));
  expect(await animating()).toBe(0);
});

test("virtualize renders only the rows in view", async ({ page }) => {
  await open(page, "virtual");
  const rows = page.locator('[data-slot="kind-conversation-row"]');
  await expect(rows.first()).toBeAttached();
  expect(await rows.count()).toBeLessThan(100);
  await atEnd(page);
  await expect(rows.last().locator("[data-message]")).toHaveAttribute("data-message", "m999");
});

test("visible range reports intersecting virtual rows, not overscan", async ({ page }) => {
  await open(page, "navigation");
  const matches = () =>
    viewport(page).evaluate((view) => {
      const top = view.getBoundingClientRect().top + view.clientTop;
      const bottom = top + view.clientHeight;
      const rows = [...view.querySelectorAll('[data-slot="kind-conversation-row"]')];
      const visible = rows.flatMap((row) => {
        const { top: start, bottom: end } = row.getBoundingClientRect();
        const key = row.querySelector("[data-message]")?.getAttribute("data-message");
        return key && end > top && start < bottom ? [key] : [];
      });
      const range = (window as unknown as Fixture).kindConversation.visibleRange();
      return (
        visible.length > 0 &&
        visible.length < rows.length &&
        range !== null &&
        range.first.key === visible[0] &&
        range.last.key === visible.at(-1)
      );
    });
  await expect.poll(matches).toBe(true);
  const before = await call(page, "visibleRange");
  await viewport(page).evaluate((view) => {
    view.scrollTop -= 600;
  });
  await expect.poll(() => call(page, "visibleRange")).not.toEqual(before);
  await expect.poll(matches).toBe(true);
});

test("shows the empty part with no messages", async ({ page }) => {
  await open(page, "empty");
  await expect(page.getByText("No messages yet.")).toBeVisible();
  await call(page, "append");
  await expect(page.getByText("No messages yet.")).toBeHidden();
});

test("has no axe violations", async ({ page }) => {
  await open(page);
  await scrollUp(page, 200);
  await call(page, "append");
  await expect(jump(page)).toBeVisible();
  // Axe reads colors mid-entrance otherwise. The edge fades run on scroll timelines, not time.
  const entering = () =>
    page.evaluate(() => document.getAnimations().filter((a) => a.timeline === document.timeline).length);
  await expect.poll(entering).toBe(0);
  const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
  expect(violations).toEqual([]);
});

test("is a live UI SDK primitive agents can scroll to the end", async ({ page }) => {
  await open(page);
  await expectAgentActions(page, "Conversation", ["scrollToEnd"]);
  await scrollUp(page, 200);
  expect(await act(page, "scrollToEnd")).toMatchObject({ ok: true });
  await atEnd(page);
  await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
});

type States = {
  kindConversationStates: {
    set(status: string, count?: number, error?: string): void;
    resolveRetry(): void;
    rejectRetry(): void;
    retries: { reason: string; source: string }[];
  };
};

const states = <K extends keyof States["kindConversationStates"]>(
  page: Page,
  method: K,
  ...args: unknown[]
) =>
  page.evaluate(
    ([m, a]) => {
      const target = (window as unknown as States).kindConversationStates;
      const value = target[m as K];
      return typeof value === "function"
        ? (value as (...x: unknown[]) => unknown)(...(a as unknown[]))
        : value;
    },
    [method, args] as const,
  );
const openState = async (page: Page, name: "loading" | "error" | "error-plain" | "welcome") => {
  await page.goto(`/?c=conversation&case=${name}`);
  await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
  await expect.poll(() => page.evaluate(() => "kindConversationStates" in window)).toBe(true);
};
const skeleton = (page: Page) => page.locator('[data-slot="kind-conversation-skeleton"]');
const retryButton = (page: Page) => page.getByRole("button", { name: "Retry" });
const box = (locator: Locator) => locator.evaluate((el) => JSON.stringify(el.getBoundingClientRect()));

test("explicit host attributes override conversation defaults", async ({ page }) => {
  await page.goto("/?c=conversation&case=error&overrides");
  await expect(viewport(page)).toHaveAttribute("tabindex", "-1");
  const root = page.locator('[data-slot="kind-conversation"]');
  await expect(root).toHaveRole("region");
  await expect(root).toHaveAttribute("aria-live", "off");
});

test("recovering keyboard focus to the viewport does not outline the conversation", async ({ page }) => {
  await openState(page, "error");
  await page.keyboard.press("Tab");
  await expect(viewport(page)).toBeFocused();
  const root = page.locator('[data-slot="kind-conversation"]');
  await expect(root).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Tab");
  await expect(retryButton(page)).toBeFocused();
  await states(page, "set", "loading");
  await expect(viewport(page)).toBeFocused();
  await expect(root).toHaveCSS("outline-style", "none");
});

test("recovering focus uses the host target when one is supplied", async ({ page }) => {
  await page.goto("/?c=conversation&case=error&fallback");
  await retryButton(page).focus();
  await states(page, "set", "loading");
  await expect(page.getByRole("button", { name: "Composer" })).toBeFocused();
});

test("removing a focused control from a retained row uses the host target", async ({ page }) => {
  await page.goto("/?c=conversation&case=error&fallback");
  await retryButton(page).waitFor();
  await states(page, "set", "ready", 1);
  const row = page.locator('[data-slot="kind-conversation-row"]');
  await row.evaluate((el) => {
    const wrapper = document.createElement("div");
    wrapper.tabIndex = 0;
    wrapper.dataset.focusWrapper = "";
    const button = document.createElement("button");
    button.textContent = "Inline control";
    wrapper.append(button);
    el.append(wrapper);
  });
  const control = page.getByRole("button", { name: "Inline control" });
  await row.locator("[data-focus-wrapper]").focus();
  await control.focus();
  await expect(control).toBeFocused();
  await control.evaluate((el) => el.remove());
  await expect(page.getByRole("button", { name: "Composer" })).toBeFocused();
  await expect(row).toBeVisible();
});

test("removing a decided confirmation keeps focus in the conversation without outlining it", async ({
  page,
}, testInfo) => {
  test.skip(layerOf(testInfo) !== "react", "Inline confirmation fixture");
  await page.goto("/?c=conversation&case=approval");
  const approve = page.getByRole("button", { name: "Approve", exact: true });
  await approve.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  await expect(viewport(page)).toBeFocused();
  await expect(page.locator('[data-slot="kind-conversation"]')).toHaveCSS("outline-style", "none");
});

test("loading swaps the skeleton for the rows without moving the viewport or replaying entrances", async ({
  page,
}) => {
  await openState(page, "loading");
  await expect(skeleton(page)).toBeVisible();
  await expect(skeleton(page)).toHaveAttribute("aria-hidden", "true");
  await expect(page.getByRole("status")).toHaveText("Loading conversation");
  await expect(page.getByText("What can I help with?")).toBeHidden();
  const before = await box(viewport(page));
  await states(page, "set", "ready", 31);
  await expect(page.locator('[data-message="m30"]')).toBeVisible();
  await expect(skeleton(page)).toBeHidden();
  await expect(page.getByRole("status")).toHaveCount(0);
  expect(await box(viewport(page))).toBe(before);
  await atEnd(page);
  const rows = page.locator('[data-slot="kind-conversation-row"]');
  expect(await rows.evaluateAll((els) => els.filter((el) => el.getAnimations().length > 0).length)).toBe(0);
});

test("an error shows its words and Retry, which locks while pending", async ({ page }) => {
  await openState(page, "error");
  const error = page.locator('[data-slot="kind-conversation-error"]');
  // The page loaded with this error, so it's a status, not an alert.
  await expect(error).toHaveRole("status");
  await expect(error).toContainText("Couldn't load this conversation");
  await expectAgentActions(page, "Conversation", ["scrollToEnd", "retry"]);
  await retryButton(page).click();
  await expect(retryButton(page)).toHaveAttribute("aria-disabled", "true");
  await expectAgentActions(page, "Conversation", ["scrollToEnd"]);
  // Playwright waits for an `aria-disabled` button to enable, so press it anyway.
  await retryButton(page).click({ force: true });
  expect(await states(page, "retries")).toEqual([{ reason: "retry-press", source: "mouse" }]);
  await states(page, "rejectRetry");
  await expect(retryButton(page)).not.toHaveAttribute("aria-disabled");
  await retryButton(page).focus();
  await states(page, "set", "loading");
  // Retry left while focused, so focus moves to the viewport.
  await expect(viewport(page)).toBeFocused();
  await states(page, "set", "error", 0, "The connection dropped.");
  await expect(page.getByRole("alert")).toContainText("The connection dropped.");
  await retryButton(page).click();
  await states(page, "resolveRetry");
  await states(page, "set", "ready", 3);
  await expect(page.locator('[data-message="m2"]')).toBeVisible();
});

test("an agent's retry waits for the host and succeeds once the error is gone", async ({ page }) => {
  await openState(page, "error");
  const result = act(page, "retry");
  await expect(retryButton(page)).toHaveAttribute("aria-disabled", "true");
  await states(page, "set", "loading");
  expect(await result).toMatchObject({ ok: true });
  expect(await states(page, "retries")).toEqual([{ reason: "imperative", source: "agent" }]);
});

test("without onRetry an error offers no Retry", async ({ page }) => {
  await openState(page, "error-plain");
  await expect(page.getByRole("status")).toContainText("Couldn't load this conversation");
  await expect(retryButton(page)).toHaveCount(0);
  await expectAgentActions(page, "Conversation", ["scrollToEnd"]);
});

test("web fills state parts written after it connects, and reads an unknown status as ready", async ({
  page,
}, testInfo) => {
  test.skip(!isWebElements(testInfo), "Web Components only");
  await openState(page, "loading");
  await page.evaluate(() => {
    const content = document.querySelector("kind-conversation-content") as HTMLElement;
    for (const tag of ["kind-conversation-skeleton", "kind-conversation-loading"]) {
      content.querySelector(tag)?.remove();
      content.append(document.createElement(tag));
    }
  });
  await expect(skeleton(page).locator("span")).toHaveCount(3);
  await expect(page.getByRole("status")).toHaveText("Loading conversation");
  await page.locator("kind-conversation").evaluate((el) => el.setAttribute("status", "failed"));
  await expect(page.getByText("What can I help with?")).toBeVisible();
});

test("the empty part's title and description center at 390 px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await openState(page, "welcome");
  const title = page.getByText("What can I help with?");
  const description = page.getByText("Ask about your code");
  await expect(title).toBeVisible();
  await expect(description).toBeVisible();
  const center = (locator: Locator) =>
    locator.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rect = range.getBoundingClientRect();
      return rect.left + rect.width / 2;
    });
  const middle = await viewport(page).evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return rect.left + rect.width / 2;
  });
  expect(Math.abs((await center(title)) - middle)).toBeLessThanOrEqual(1);
  expect(Math.abs((await center(description)) - middle)).toBeLessThanOrEqual(1);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

for (const scheme of ["light", "dark"] as const)
  for (const name of ["loading", "error", "welcome"] as const)
    test(`has no axe violations ${name}, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await openState(page, name);
      // The fixture page has no background of its own, which axe reads as white.
      await page.addStyleTag({ content: "html { background: var(--kind-color-surface); }" });
      const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
      expect(violations).toEqual([]);
    });

type Position = { key: string; offset: number; atEnd: boolean };
type Restore = {
  kindRestore: {
    show(thread: "a" | "b"): void;
    showLate(thread: "a" | "b"): void;
    remount(): void;
    position(): Position | undefined;
    restore(position: Position | undefined): void;
  };
};
const restoreCall = <K extends keyof Restore["kindRestore"]>(
  page: Page,
  method: K,
  ...args: Parameters<Restore["kindRestore"][K]>
) =>
  page.evaluate(
    ([m, a]) =>
      (window as unknown as Restore).kindRestore[m as K](...(a as [never])) as ReturnType<
        Restore["kindRestore"][K]
      >,
    [method, args] as const,
  );
const openRestore = async (page: Page) => {
  await page.goto("/?c=conversation&case=restore");
  await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
  await expect(page.locator('[data-message="a999"]')).toBeVisible();
};
// Scrolls the viewport as a reader would, then lets the rows there render and measure.
const scrollTo = async (page: Page, top: number) => {
  await viewport(page).evaluate((el, to) => {
    el.scrollTop = to;
  }, top);
  await nextFrame(viewport(page));
  await nextFrame(viewport(page));
};
/** The first message in view and its row's top, relative to the viewport. */
const firstShown = (page: Page) =>
  viewport(page).evaluate((el) => {
    const top = el.getBoundingClientRect().top;
    const rows = [...el.querySelectorAll<HTMLElement>('[data-slot="kind-conversation-row"]')]
      .map((row) => ({
        id: (row.querySelector("[data-message]") as HTMLElement).dataset.message as string,
        rect: row.getBoundingClientRect(),
      }))
      .sort((a, b) => a.rect.top - b.rect.top);
    const row = rows.find(({ rect }) => rect.bottom > top) as (typeof rows)[number];
    return { id: row.id, top: row.rect.top - top };
  });
const topOf = (page: Page, id: string) =>
  viewport(page).evaluate(
    (el, message) =>
      (
        (el.querySelector(`[data-message="${message}"]`) as HTMLElement).closest(
          '[data-slot="kind-conversation-row"]',
        ) as HTMLElement
      ).getBoundingClientRect().top - el.getBoundingClientRect().top,
    id,
  );

test.describe("keeping rows and the reader's place", () => {
  test("a focused row stays rendered and focused after it scrolls away", async ({ page }) => {
    await openRestore(page);
    await scrollTo(page, 2000);
    const id = await viewport(page).evaluate((el) => {
      const message = el.querySelectorAll<HTMLElement>("[data-message]")[3] as HTMLElement;
      message.tabIndex = 0;
      message.focus();
      return message.dataset.message as string;
    });
    await scrollTo(page, 2000 + 200 * 120);
    await expect(page.locator(`[data-message="${id}"]`)).toBeFocused();
  });

  test("the last row stays rendered while scrolled up, and its growth is measured", async ({ page }) => {
    await openRestore(page);
    await scrollTo(page, 0);
    const size = () =>
      page
        .locator('[data-slot="kind-conversation-content"]')
        .evaluate((el) => Number.parseFloat(el.style.getPropertyValue("--kind-conversation-size")));
    const before = await size();
    await page.evaluate(() => (window as unknown as Fixture).kindConversation.stream(" and more".repeat(80)));
    await expect(page.locator('[data-message="a999"]')).toBeAttached();
    await expect.poll(size).toBeGreaterThan(before + 100);
    expect(await scrollTop(page)).toBe(0);
  });

  test("a position saved mid-row comes back within 1px after a remount", async ({ page }) => {
    await openRestore(page);
    await scrollTo(page, 40_000);
    await scrollTo(page, 40_037);
    const shown = await firstShown(page);
    await restoreCall(page, "remount");
    await expect(page.locator(`[data-message="${shown.id}"]`)).toBeVisible();
    await expect.poll(async () => Math.abs((await topOf(page, shown.id)) - shown.top)).toBeLessThanOrEqual(1);
    await expect(page.locator('[data-slot="kind-conversation"]')).not.toHaveAttribute("data-following");
  });

  test("position and restore bring the reader back to the same row", async ({ page }) => {
    await openRestore(page);
    await scrollTo(page, 25_013);
    const shown = await firstShown(page);
    const position = await restoreCall(page, "position");
    expect(position).toMatchObject({ key: shown.id, atEnd: false });
    await scrollTo(page, 3000);
    await restoreCall(page, "restore", position);
    await expect.poll(async () => Math.abs((await topOf(page, shown.id)) - shown.top)).toBeLessThanOrEqual(1);
  });

  test("a position at the end restores following", async ({ page }) => {
    await openRestore(page);
    await atEnd(page);
    await restoreCall(page, "remount");
    await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
    await atEnd(page);
  });

  test("a position whose message is gone restores to the end", async ({ page }) => {
    await openRestore(page);
    await scrollTo(page, 9000);
    await restoreCall(page, "restore", { key: "gone", offset: 12, atEnd: false });
    await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
    await atEnd(page);
  });

  test("switching positionKey keeps each thread's place", async ({ page }) => {
    await openRestore(page);
    await scrollTo(page, 31_011);
    const shown = await firstShown(page);
    await restoreCall(page, "show", "b");
    // A thread with nothing saved opens at its end.
    await expect(page.locator('[data-message="b999"]')).toBeVisible();
    await atEnd(page);
    await restoreCall(page, "show", "a");
    await expect(page.locator(`[data-message="${shown.id}"]`)).toBeVisible();
    await expect.poll(async () => Math.abs((await topOf(page, shown.id)) - shown.top)).toBeLessThanOrEqual(1);
    await restoreCall(page, "show", "b");
    await atEnd(page);
  });

  test("a saved position waits for messages that arrive after the key changes", async ({ page }) => {
    await openRestore(page);
    await scrollTo(page, 18_029);
    const shown = await firstShown(page);
    await restoreCall(page, "show", "b");
    await atEnd(page);
    await restoreCall(page, "showLate", "a");
    await expect(page.locator(`[data-message="${shown.id}"]`)).toBeVisible();
    await expect.poll(async () => Math.abs((await topOf(page, shown.id)) - shown.top)).toBeLessThanOrEqual(1);
  });

  test("position names the first message in view, not one in the padding above it", async ({ page }) => {
    await openRestore(page);
    await scrollTo(page, 12_000);
    const shown = await firstShown(page);
    const position = await restoreCall(page, "position");
    expect(position?.key).toBe(shown.id);
    expect(Math.abs((position?.offset ?? 0) + shown.top)).toBeLessThanOrEqual(1);
  });
});
