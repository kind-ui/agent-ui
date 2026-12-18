import { expect, type Page, test } from "@playwright/test";

// `usage`: two answers whose `metadata` is what `usageMetadata` writes, the second continued after an approval (two
// runs), a 128,000-token `contextSize`, and `ChatConversation usage`. `composer` seeds a route that sent `usage` alone.

const composer = (page: Page) => page.getByRole("form", { name: "Message" });
const meter = (page: Page) => composer(page).getByRole("button", { name: /tokens/ });
const details = (page: Page) => page.getByRole("dialog", { name: /% full/ });
const answers = (page: Page) => page.getByRole("article", { name: "Assistant message" });

test("the Context Meter fills from the last step, and its details list the thread's tokens and cost", async ({
  page,
}) => {
  await page.goto("/?c=ai-sdk-chat&case=usage");
  await expect(meter(page)).toHaveAccessibleName(/^51,600 of 128,000 tokens, 40%/);
  await meter(page).click();
  await expect(details(page).locator("dt")).toHaveText(["Input", "Output", "Reasoning", "Cached", "Cost"]);
  await expect(details(page).locator("dd")).toHaveText(["132,000", "2,200", "300", "20,000", "$0.13"]);
});

test("a route that sent only each step's usage shows tokens without a cost", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=composer");
  await expect(meter(page)).toHaveAccessibleName(/^57,600 of 128,000 tokens, 45%/);
  await meter(page).click();
  await expect(details(page).locator("dt")).toHaveText(["Input", "Output"]);
});

test("each answer shows its turn's tokens and cost, continuations included", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=usage");
  await expect(answers(page).locator("[data-chat-usage]")).toHaveText([
    "31.2K tokens · $0.04",
    "103K tokens · $0.09",
  ]);
  await expect(page.getByRole("article", { name: "Your message" }).locator("[data-chat-usage]")).toHaveCount(
    0,
  );
});

test("without usage, answers show none", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=composer");
  await expect(answers(page)).toHaveCount(1);
  await expect(page.locator("[data-chat-usage]")).toHaveCount(0);
});
