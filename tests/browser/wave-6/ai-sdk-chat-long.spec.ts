import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";

// Wave 8 D4 and D5: a long chat keeps the reader's place per chat, and finds any message, rendered or not.

type Fixture = { kindAiChat: { push(text: string): void; end(): void } };

const viewport = (page: Page) => page.locator('[data-slot="kind-conversation-viewport"]');
const conversation = (page: Page) => page.locator('[data-slot="kind-conversation"]');
const bar = (page: Page) => page.getByRole("search", { name: "Search in conversation" });
const field = (page: Page) => bar(page).getByRole("searchbox");
const count = (page: Page) => page.locator('[data-slot="kind-conversation-search-count"]');
const prompt = (page: Page) => page.getByRole("textbox", { name: "Prompt" });
const distanceFromEnd = (page: Page) =>
  viewport(page).evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);
const atEnd = (page: Page) => expect.poll(() => distanceFromEnd(page)).toBeLessThanOrEqual(1);
const frames = (page: Page) =>
  page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const scrollTo = async (page: Page, top: number) => {
  await viewport(page).evaluate((el, to) => {
    el.scrollTop = to;
  }, top);
  await frames(page);
  await frames(page);
};

/** The `nth` row in view: its text, and its top relative to the viewport. */
const rowTop = (page: Page, nth: number) =>
  viewport(page).evaluate((el, at) => {
    const top = el.getBoundingClientRect().top;
    const rows = [...el.querySelectorAll<HTMLElement>('[data-slot="kind-conversation-row"]')].sort(
      (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top,
    );
    const visible = rows.filter((row) => row.getBoundingClientRect().bottom > top);
    const row = visible[at] as HTMLElement;
    return { text: row.textContent ?? "", top: row.getBoundingClientRect().top - top };
  }, nth);

const select = async (page: Page, title: string) => {
  await page.getByRole("gridcell", { name: new RegExp(`^${title}`) }).click();
  await expect(page.getByRole("row").filter({ hasText: title }).locator('[aria-current="page"]')).toHaveCount(
    1,
  );
  await expect(conversation(page)).not.toHaveAttribute("data-status");
};

test.describe("switching chats", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?c=ai-sdk-chat-threads&case=many-1000");
    await select(page, "Fix sign in");
    await atEnd(page);
  });

  test("A, then B, then A brings the reader back to the same place", async ({ page }) => {
    await scrollTo(page, 30_000);
    await scrollTo(page, 30_023);
    const before = await rowTop(page, 0);
    await select(page, "Plan the launch");
    // A chat with nothing saved opens at its end.
    await atEnd(page);
    await select(page, "Fix sign in");
    await expect
      .poll(async () => {
        const now = await rowTop(page, 0);
        return now.text === before.text ? Math.abs(now.top - before.top) : Number.POSITIVE_INFINITY;
      })
      .toBeLessThanOrEqual(1);
    await expect(conversation(page)).not.toHaveAttribute("data-following");
    // The chat's history came back with it: none of it counts as new.
    await expect(page.getByRole("button", { name: /new message/ })).toHaveCount(0);
  });

  test("a chat left at its end comes back at its end, following", async ({ page }) => {
    await select(page, "Plan the launch");
    await atEnd(page);
    await select(page, "Fix sign in");
    await atEnd(page);
    await expect(conversation(page)).toHaveAttribute("data-following", "");
  });
});

test.describe("find", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?c=ai-sdk-chat&case=history-1000");
    await expect(conversation(page)).toHaveAttribute("data-following", "");
  });

  test("mod+f finds a message 900 rows up, scrolls to it and marks it", async ({ page }) => {
    await prompt(page).focus();
    await page.keyboard.press("ControlOrMeta+f");
    await expect(field(page)).toBeFocused();
    await field(page).fill("flaky");
    await expect(count(page)).toHaveText("1 of 1");
    await field(page).press("Enter");
    const found = page
      .getByRole("article", { name: "Your message" })
      .filter({ hasText: "Which test is flaky" });
    await expect(found).toBeInViewport();
    await expect(page.locator('[data-slot="kind-conversation-mark"]')).toHaveCount(1);
  });

  test("Escape gives focus back to where it was", async ({ page }) => {
    await prompt(page).focus();
    await page.keyboard.press("ControlOrMeta+f");
    await field(page).fill("flaky");
    await field(page).press("Escape");
    await field(page).press("Escape");
    await expect(bar(page)).toBeHidden();
    await expect(prompt(page)).toBeFocused();
  });

  test("the streaming answer is searched once it settles", async ({ page }) => {
    await prompt(page).fill("endless");
    await prompt(page).press("Enter");
    await expect(page.getByRole("article", { name: "Assistant message" }).last()).toContainText(
      "Thinking about",
    );
    await page.evaluate(() => (window as unknown as Fixture).kindAiChat.push(" zebra"));
    await page.keyboard.press("ControlOrMeta+f");
    await field(page).fill("zebra");
    await expect(page.getByRole("article", { name: "Assistant message" }).last()).toContainText("zebra");
    await expect(count(page)).toHaveText("0 of 0");
    await page.evaluate(() => (window as unknown as Fixture).kindAiChat.end());
    await expect(count(page)).toHaveText("1 of 1");
  });

  test("an agent searches through the composed search", async ({ page }) => {
    await page.keyboard.press("ControlOrMeta+f");
    await expect(field(page)).toBeFocused();
    await expectAgentActions(page, "Search in conversation", ["search", "close", "press"]);
    await page.evaluate(() =>
      (window as unknown as { agent: { act(input: unknown): Promise<unknown> } }).agent.act({
        steps: [{ ref: "Search in conversation", action: "search", args: ["flaky"] }],
      }),
    );
    await expect(count(page)).toHaveText("1 of 1");
  });
});

test("without search, mod+f is the browser's", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=nosearch");
  await expect(conversation(page)).toHaveAttribute("data-following", "");
  await prompt(page).focus();
  await page.keyboard.press("ControlOrMeta+f");
  await expect(page.locator('[data-slot="kind-conversation-search"]')).toHaveCount(0);
  await expect(prompt(page)).toBeFocused();
});

test("a resized terminal keeps its height when its row scrolls away and back", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=resizable-terminal");
  const panel = page.locator("[data-terminal-resize-panel]");
  const grip = page.getByRole("separator", { name: "Resize output" });
  await atEnd(page);
  await expect(panel).toHaveCount(0);

  const trigger = page.getByRole("button", { name: "tail -n 80 build.log" });
  await scrollTo(page, 0);
  await trigger.click();
  await expect(grip).toBeVisible();
  const before = (await panel.boundingBox())?.height ?? 0;
  await grip.focus();
  for (let i = 0; i < 10; i++) await grip.press("ArrowDown");
  await expect.poll(async () => (await panel.boundingBox())?.height ?? 0).toBeGreaterThan(before + 20);
  const resized = Math.round((await panel.boundingBox())?.height ?? 0);

  // The conversation keeps the focused row, so focus leaves it first. Then far enough that the row is dropped, and back.
  await prompt(page).focus();
  await viewport(page).evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(panel).toHaveCount(0);
  await scrollTo(page, 0);
  await trigger.click();
  await expect(grip).toBeVisible();
  await expect.poll(async () => Math.round((await panel.boundingBox())?.height ?? 0)).toBe(resized);
});
