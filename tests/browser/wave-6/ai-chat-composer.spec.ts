import { expect, type Page, test } from "@playwright/test";

// `ChatComposer` given an empty Context Bar `above` and an Approval Mode in `controls`, with a seeded turn whose
// `metadata.usage` fills 45% of a 128,000-token `contextSize`.

const composer = (page: Page) => page.getByRole("form", { name: "Message" });
const prompt = (page: Page) => page.getByRole("textbox", { name: "Prompt" });

test("added controls keep Attach and Send, and an empty Context Bar takes no room", async ({ page }) => {
  await page.goto("/?c=ai-chat&case=composer");
  const form = composer(page);
  await expect(form.getByRole("button", { name: "Attach files" })).toBeVisible();
  await expect(form.getByRole("button", { name: "Send" })).toBeVisible();
  await expect(form.getByRole("button", { name: "Approvals, Ask first" })).toBeVisible();
  await expect(form.locator('[data-context-bar-part="root"]')).toBeHidden();
  // Attach and the added controls share one row, under the prompt, centered on it.
  const [attach, mode] = await Promise.all([
    form.getByRole("button", { name: "Attach files" }).boundingBox(),
    form.getByRole("button", { name: "Approvals, Ask first" }).boundingBox(),
  ]);
  const middle = (box: { y: number; height: number } | null) =>
    Math.round((box?.y ?? 0) + (box?.height ?? 0) / 2);
  expect(middle(attach)).toBe(middle(mode));
});

test("the Context Meter shows the last request's usage against contextSize", async ({ page }) => {
  await page.goto("/?c=ai-chat&case=composer");
  await expect(composer(page).getByRole("button", { name: /^57,600 of 128,000 tokens, 45%/ })).toBeVisible();
});

test("Approval Mode offers ask first, allow edits and full access, which is marked risky", async ({
  page,
}) => {
  await page.goto("/?c=ai-chat&case=composer");
  await composer(page).getByRole("button", { name: "Approvals, Ask first" }).click();
  await expect(page.getByRole("menuitemradio")).toHaveText([
    /^Ask first/,
    /^Allow edits/,
    /Full access.*Risky/,
  ]);
  await page.getByRole("menuitemradio", { name: /^Full access/ }).click();
  await expect(composer(page).getByRole("button", { name: "Approvals, Full access, risky" })).toBeVisible();
});

test("ArrowUp in an empty prompt brings back what the person sent", async ({ page }) => {
  await page.goto("/?c=ai-chat&case=composer");
  await prompt(page).click();
  await page.keyboard.press("ArrowUp");
  await expect(prompt(page)).toHaveText("Run the tests");
});

test("an unsent draft comes back after a reload", async ({ page }) => {
  await page.goto("/?c=ai-chat&case=composer");
  await prompt(page).click();
  await page.keyboard.type("Half a thought");
  await page.reload();
  await expect(prompt(page)).toHaveText("Half a thought");
  await expect(page.getByText("Draft restored")).toBeVisible();
});
