import { expect, type Page, test } from "@playwright/test";

// `ChatComposer` given an empty Context Bar `above`, a Voice button in `controls`, `settings` with `models` and `approvalMode`, and a seeded turn whose
// `metadata.usage` fills 45% of a 128,000-token `contextSize`. Each request records `settings.forRequest`.

type Fixture = { kindAiChat: { end(): void; sentSettings: Record<string, string>[] } };

const composer = (page: Page) => page.getByRole("form", { name: "Message" });
const prompt = (page: Page) => page.getByRole("textbox", { name: "Prompt" });
const MODEL = "Model, Claude Opus 5.5, Medium effort";
const sentSettings = (page: Page) =>
  page.evaluate(() => (window as unknown as Fixture).kindAiChat.sentSettings);

test("added controls keep Attach and Send, and an empty Context Bar takes no room", async ({ page }) => {
  await page.goto("/?c=ai-chat&case=composer");
  const form = composer(page);
  await expect(form.getByRole("button", { name: "Attach files" })).toBeVisible();
  await expect(form.getByRole("button", { name: "Send" })).toBeVisible();
  await expect(form.getByRole("button", { name: "Approvals, Ask first" })).toBeVisible();
  await expect(form.locator('[data-context-bar-part="root"]')).toBeHidden();
  // Attach, the model, the approval mode, the host's control and the Context Meter share one row, in that order.
  const boxes = await Promise.all(
    [
      form.getByRole("button", { name: "Attach files" }),
      form.getByRole("button", { name: MODEL }),
      form.getByRole("button", { name: "Approvals, Ask first" }),
      form.getByRole("button", { name: "Voice" }),
      form.getByRole("button", { name: /^57,600 of 128,000 tokens/ }),
    ].map((control) => control.boundingBox()),
  );
  const middle = (box: { y: number; height: number } | null) =>
    Math.round((box?.y ?? 0) + (box?.height ?? 0) / 2);
  expect(new Set(boxes.map(middle)).size).toBe(1);
  const starts = boxes.map((box) => box?.x ?? 0);
  expect(starts).toEqual([...starts].sort((a, b) => a - b));
});

test("a choice made while a turn runs says it applies to the next message, which sends it", async ({
  page,
}) => {
  await page.goto("/?c=ai-chat&case=composer");
  const form = composer(page);
  await prompt(page).fill("endless");
  await prompt(page).press("Enter");
  await expect(page.getByRole("article", { name: "Assistant message" }).last()).toContainText(
    "Thinking about",
  );
  const note = form.getByText("Applies to your next message");
  await expect(note).toBeHidden();

  await form.getByRole("button", { name: "Approvals, Ask first" }).click();
  await page.getByRole("menuitemradio", { name: /^Allow edits/ }).click();
  await expect(note).toBeVisible();
  await page.evaluate(() => (window as unknown as Fixture).kindAiChat.end());
  await expect(note).toBeHidden();

  await form.getByRole("button", { name: MODEL }).click();
  await page.getByRole("menuitem", { name: /^Model/ }).press("Enter");
  await page.getByRole("menuitemradio", { name: /GPT-6\.1 Terra/ }).click();
  await page.keyboard.press("Escape");
  await prompt(page).fill("Run the tests again");
  await prompt(page).press("Enter");
  await expect
    .poll(() => sentSettings(page))
    .toEqual([
      { model: "opus", effort: "medium", mode: "ask" },
      { model: "terra", effort: "medium", mode: "edits" },
    ]);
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
