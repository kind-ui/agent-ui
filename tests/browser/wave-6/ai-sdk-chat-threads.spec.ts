import { expect, type Page, test } from "@playwright/test";

// Spec D7: threads over the host's store, a chat per open thread, so a run keeps going when the person switches.

type Fixture = { kindAiChat: { end(): void; push(text: string): void } };
type Watched = { kindMutations: number };
type Loads = { kindThreads: { hold(): void; release(): void; failLoads(fail: boolean): void } };
const loads = (page: Page, call: "hold" | "release" | "fail" | "succeed") =>
  page.evaluate((call) => {
    const { kindThreads } = window as unknown as Loads;
    if (call === "hold") kindThreads.hold();
    else if (call === "release") kindThreads.release();
    else kindThreads.failLoads(call === "fail");
  }, call);

const prompt = (page: Page) => page.getByRole("textbox", { name: "Prompt" });
const assistant = (page: Page) => page.getByRole("article", { name: "Assistant message" });
const thread = (page: Page, title: string) => page.getByRole("row").filter({ hasText: title });
// Threads without an `href` are selected in place, so their rows hold no link.
const select = async (page: Page, title: string) => {
  // A row's mark joins its name: "Fix sign in Done".
  await page.getByRole("gridcell", { name: new RegExp(`^${title}`) }).click();
  await expect(thread(page, title).locator('[aria-current="page"]')).toHaveCount(1);
};
const send = async (page: Page, text: string) => {
  await prompt(page).fill(text);
  await prompt(page).press("Enter");
  await expect(page.getByRole("article", { name: "Your message" }).last()).toContainText(text);
};

test.beforeEach(async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat-threads&case=basic");
  await expect(thread(page, "Fix sign in")).toBeVisible();
});

test("opening a thread shows its stored messages", async ({ page }) => {
  await select(page, "Fix sign in");
  await expect(assistant(page)).toContainText("The redirect drops it before the callback.");
  await select(page, "Plan the launch");
  await expect(assistant(page)).toContainText("Three steps: docs, demo, post.");
});

test("a run keeps going in a thread left behind, and its row says when it needs you", async ({ page }) => {
  await select(page, "Fix sign in");
  await send(page, "approval");
  await expect(assistant(page).last().locator('[data-slot="kind-tool"]')).toHaveAttribute(
    "data-status",
    "awaiting-input",
  );

  await select(page, "Plan the launch");
  await expect(thread(page, "Fix sign in").getByRole("img", { name: "Waiting for approval" })).toBeVisible();

  // Back in the thread, the approval is where it was; approving runs the tool and the model goes on.
  await select(page, "Fix sign in");
  const tool = assistant(page).last().locator('[data-slot="kind-tool"]');
  await tool.getByRole("button", { name: "Approve" }).click();
  await expect(assistant(page).last()).toContainText("Merged branches are cleaned up.");
  await expect(thread(page, "Fix sign in").getByRole("img")).toHaveCount(0);
});

test("a run that finishes while the person reads another thread is marked done until they look", async ({
  page,
}) => {
  await select(page, "Fix sign in");
  await send(page, "endless");
  await expect(assistant(page).last()).toContainText("Thinking about");
  await expect(thread(page, "Fix sign in").getByRole("img", { name: "Running" })).toBeVisible();

  await select(page, "Plan the launch");
  await page.evaluate(() => (window as unknown as Fixture).kindAiChat.end());
  await expect(thread(page, "Fix sign in").getByRole("img", { name: "Done" })).toBeVisible();

  await select(page, "Fix sign in");
  await expect(assistant(page).last()).toHaveAttribute("data-status", "complete");
  await expect(thread(page, "Fix sign in").getByRole("img")).toHaveCount(0);
});

test("a new chat shows in the list once it has a message, titled by it", async ({ page }) => {
  await page.getByRole("button", { name: "New chat" }).click();
  await send(page, "text");
  await expect(thread(page, "text")).toBeVisible();
  await expect(assistant(page)).toContainText("Here is a short answer in a few words.");
  await select(page, "Fix sign in");
  await select(page, "text");
  await expect(assistant(page)).toContainText("Here is a short answer in a few words.");
});

test("a chunk in the open chat changes nothing in the list", async ({ page }) => {
  await select(page, "Fix sign in");
  await send(page, "endless");
  await expect(thread(page, "Fix sign in").getByRole("img", { name: "Running" })).toBeVisible();
  await page.evaluate(() => {
    const list = document.querySelector('[data-slot="kind-thread-list"]') as Element;
    const watched = window as unknown as Watched;
    watched.kindMutations = 0;
    new MutationObserver((records) => {
      watched.kindMutations += records.length;
    }).observe(list, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  for (const words of ["the redirect", " and the callback", " path."])
    await page.evaluate((text) => (window as unknown as Fixture).kindAiChat.push(text), words);
  await expect(assistant(page).last()).toContainText("callback path.");
  expect(await page.evaluate(() => (window as unknown as Watched).kindMutations)).toBe(0);
  await page.evaluate(() => (window as unknown as Fixture).kindAiChat.end());
});

test("while a thread loads, the chat shown before takes no message", async ({ page }) => {
  await select(page, "Fix sign in");
  await loads(page, "hold");
  await page.getByRole("gridcell", { name: /^Plan the launch/ }).click();
  await expect(prompt(page)).toHaveAttribute("contenteditable", "false");
  await loads(page, "release");
  await expect(assistant(page)).toContainText("Three steps: docs, demo, post.");
  await expect(prompt(page)).toHaveAttribute("contenteditable", "true");
});

test("a thread that fails to load says so, and Retry loads it", async ({ page }) => {
  await loads(page, "fail");
  await page.getByRole("gridcell", { name: /^Plan the launch/ }).click();
  await expect(page.getByText("Couldn't load the chat")).toBeVisible();
  await expect(prompt(page)).toHaveAttribute("contenteditable", "false");
  await loads(page, "succeed");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(assistant(page)).toContainText("Three steps: docs, demo, post.");
});

test("Enter opens a thread whose row has no link", async ({ page }) => {
  await page
    .getByRole("gridcell", { name: /^Plan the launch/ })
    .locator("[tabindex]")
    .first()
    .focus();
  await page.keyboard.press("Enter");
  await expect(thread(page, "Plan the launch").locator('[aria-current="page"]')).toHaveCount(1);
  await expect(assistant(page)).toContainText("Three steps: docs, demo, post.");
});
