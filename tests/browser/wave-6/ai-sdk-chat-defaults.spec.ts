import { expect, type Page, test } from "@playwright/test";

// `ChatConversation` with nothing but the chat and a few callbacks: every default on.

const answer = (page: Page) => page.getByRole("article", { name: "Assistant message" });
const question = (page: Page) => page.getByRole("article", { name: "Your message" });

test("a turn's work folds into one line naming every kind of work and the whole turn's time", async ({
  page,
}) => {
  await page.goto("/?c=ai-sdk-chat&case=defaults");
  const line = answer(page).getByRole("button", {
    name: "Ran npm test, edited src/sign-in.ts and checked 1 forecast, 20 sec",
  });
  await expect(line).toHaveAttribute("aria-expanded", "false");
  await expect(answer(page).getByText("It's sunny in Lisbon.")).toBeVisible();
  // What a tool made shows under the answer, not inside the folded turn.
  await expect(answer(page).locator("[data-weather-card]")).toHaveText("Forecast card: Lisbon");
  await expect(answer(page).locator("[data-weather-card]")).toBeVisible();
});

test("every message has Copy; a person's Edit, an answer's Regenerate, thumbs and the host's actions", async ({
  page,
}) => {
  await page.goto("/?c=ai-sdk-chat&case=defaults");
  const reply = answer(page);
  await expect(reply.getByRole("button", { name: "Copy" })).toBeVisible();
  await expect(reply.getByRole("button", { name: "Regenerate" })).toBeVisible();
  await expect(reply.getByRole("button", { name: "Share" })).toBeVisible();
  await expect(reply.locator("[data-message-footer]")).toHaveText("Footer of a0");
  await reply.getByRole("button", { name: "Good response" }).click();
  expect(
    await page.evaluate(
      () => (window as unknown as { kindAiChat: { feedback: unknown } }).kindAiChat.feedback,
    ),
  ).toEqual([["a0", "up"]]);

  const mine = question(page);
  await expect(mine.getByRole("button", { name: "Copy", includeHidden: true })).toHaveCount(1);
  await expect(mine.getByRole("button", { name: "Edit", includeHidden: true })).toHaveCount(1);
  await expect(page.locator("[data-chat-title]")).toHaveText("Sign in fix");
});

test("More downloads the whole chat as Markdown, each message under who wrote it", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=defaults");
  await answer(page).getByRole("button", { name: "More actions" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "Download chat" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("chat.md");
  const { readFile } = await import("node:fs/promises");
  const text = await readFile((await download.path()) as string, "utf8");
  expect(text).toMatch(/^## You\n\n/);
  expect(text).toContain("## Assistant\n\n");
  expect(text).toContain("It's sunny in Lisbon.");
});

test("a person's actions take no room at rest and show on hover", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=defaults");
  const mine = question(page);
  const bubble = mine.locator('[data-slot="kind-message-content"]');
  const [article, content] = await Promise.all([mine.boundingBox(), bubble.boundingBox()]);
  // The article is as tall as its bubble: the toolbar floats below it.
  expect(Math.round(article?.height ?? 0)).toBe(Math.round(content?.height ?? -1));
  const actions = mine.getByRole("toolbar", { name: "Message actions" });
  await expect(actions).toHaveCSS("opacity", "0");
  await mine.hover();
  await expect(actions).toHaveCSS("opacity", "1");
});

test("with actions always shown, every message's take a row, and with hover, none do", async ({ page }) => {
  const toolbars = (selector: string) =>
    page
      .locator(`${selector} [data-slot="kind-message-toolbar"]`)
      .evaluateAll((all) =>
        all.map((el) => [
          getComputedStyle(el).position,
          getComputedStyle(el.querySelector('[role="toolbar"]') as Element).opacity,
        ]),
      );
  await page.goto("/?c=ai-sdk-chat&case=actions-always");
  await expect(page.getByRole("article")).toHaveCount(4);
  await page.mouse.move(0, 0);
  expect(await toolbars("[data-kind-chat]")).toEqual(Array(4).fill(["static", "1"]));

  await page.goto("/?c=ai-sdk-chat&case=actions-hover");
  await expect(page.getByRole("article")).toHaveCount(4);
  await page.mouse.move(0, 0);
  await expect.poll(() => toolbars("[data-kind-chat]")).toEqual(Array(4).fill(["absolute", "0"]));
});

test("the conversation keeps a reading width in a wide container", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?c=ai-sdk-chat&case=defaults");
  const content = page.locator('[data-slot="kind-conversation-content"]');
  const box = await content.boundingBox();
  // 48rem of text, plus the content's padding on each side.
  expect(box?.width).toBe(800);
});

test("an empty chat greets the person and sends a starter in one press", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=starters");
  await expect(page.getByText("How can I help?")).toBeVisible();
  await page.getByRole("button", { name: /^Explain this project/ }).click();
  await expect(question(page)).toContainText("Explain it.");
});

test("thinking that streams after a tool stays in view outside the fold, then folds once done", async ({
  page,
}) => {
  await page.goto("/?c=ai-sdk-chat&case=grouped");
  const prompt = page.getByRole("textbox", { name: "Prompt" });
  await prompt.fill("thinking");
  await prompt.press("Enter");
  const turn = answer(page).last();
  const thinking = turn.locator('[data-slot="kind-reasoning"]');
  await expect(thinking).toBeVisible();
  await expect(thinking).toHaveAttribute("data-status", "running");
  // It isn't inside the turn's group while it streams.
  await expect(turn.locator('[data-slot="kind-step-group"] [data-slot="kind-reasoning"]')).toHaveCount(0);

  await page.evaluate(() => (window as unknown as { kindAiChat: { end(): void } }).kindAiChat.end());
  await expect(turn.getByText("Sunny in Lisbon.")).toBeVisible();
  await expect(turn.locator('[data-slot="kind-step-group"] [data-slot="kind-reasoning"]')).toHaveCount(1);
});

test("Read aloud reads an answer's plain text with the browser's voices", async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, {
      kindSpoken: spoken,
      SpeechSynthesisUtterance: class {
        lang = "";
        onend: (() => void) | null = null;
        constructor(public text: string) {}
      },
    });
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        cancel: () => {},
        resume: () => {},
        speak: (utterance: { text: string }) => void spoken.push(utterance.text),
      },
    });
  });
  await page.goto("/?c=ai-sdk-chat&case=read-aloud");
  const last = answer(page).last();
  await expect(question(page).first().getByRole("button", { name: "Read aloud" })).toHaveCount(0);
  await last.getByRole("button", { name: "Read aloud" }).click();
  await expect(last.getByRole("button", { name: "Stop reading" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { kindSpoken: string[] }).kindSpoken)).toEqual([
    await last.locator('[data-slot="kind-message-content"]').innerText(),
  ]);
});
