import { expect, type Page, test } from "@playwright/test";

// Spec D4, R7, R9: the AI SDK's queue and steering, through `ChatComposer`'s `queue` and `steer`.

type Fixture = { kindAiChat: { end(): void } };

const prompt = (page: Page) => page.getByRole("textbox", { name: "Prompt" });
const assistant = (page: Page) => page.getByRole("article", { name: "Assistant message" });
const yours = (page: Page) => page.getByRole("article", { name: "Your message" });
const queued = (page: Page) => page.locator('[data-slot="kind-queue-item"]');
const send = (page: Page) => page.getByRole("button", { name: /^(Steer|Queue)$/ });
const end = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindAiChat.end());

const open = async (page: Page, variant: "queue" | "queue-only") => {
  await page.goto(`/?c=ai-sdk-chat&case=${variant}`);
  await expect(prompt(page)).toBeVisible();
};

const type = async (page: Page, text: string) => {
  await prompt(page).fill(text);
  await prompt(page).press("Enter");
  await expect(prompt(page)).toHaveText("");
};

// A turn that runs until the test ends it.
const run = async (page: Page) => {
  await type(page, "endless");
  await expect(assistant(page)).toContainText("Thinking about");
};

const expectSent = (page: Page, texts: string[]) =>
  expect(yours(page)).toHaveText(texts.map((text) => new RegExp(text)));

test("messages sent while a turn runs queue in the docked Queue, then go in order", async ({ page }) => {
  await open(page, "queue-only");
  await run(page);
  for (const text of ["one", "two", "three"]) await type(page, text);
  await expect(queued(page)).toHaveText([/one/, /two/, /three/]);
  await expect(page.getByRole("list").filter({ has: queued(page).first() })).toBeVisible();

  await end(page);
  await expect(queued(page)).toHaveCount(0);
  await expect(yours(page).last()).toHaveText(/three/);
  await expect(assistant(page).last()).toHaveAttribute("data-status", "complete");
  // Each sent message rose to the top of the view, so the earlier turns are above it.
  await page.locator('[data-slot="kind-conversation-viewport"]').evaluate((el) => el.scrollTo(0, 0));
  await expectSent(page, ["endless", "one", "two", "three"]);
});

test("without steer, Send queues and there's no menu; with it, Steer and its menu", async ({ page }) => {
  await open(page, "queue-only");
  await run(page);
  await prompt(page).fill("one");
  await expect(send(page)).toHaveText("Queue");
  await expect(page.getByRole("button", { name: "More ways to send" })).toHaveCount(0);

  await open(page, "queue");
  await run(page);
  await prompt(page).fill("one");
  await expect(send(page)).toHaveText("Steer");
  await page.getByRole("button", { name: "More ways to send" }).click();
  await expect(page.getByRole("menuitem")).toHaveText([/Steer now/, /Queue for later/, /Stop and send/]);
});

test("Edit gives a queued message back, and sending it again puts it last", async ({ page }) => {
  await open(page, "queue-only");
  await run(page);
  await type(page, "one");
  await type(page, "two");
  await queued(page).first().getByRole("button", { name: "Edit" }).click();
  await expect(prompt(page)).toHaveText("one");
  await expect(queued(page)).toHaveText([/two/]);
  await prompt(page).fill("one, edited");
  await prompt(page).press("Enter");
  await expect(queued(page)).toHaveText([/two/, /one, edited/]);
  await queued(page).first().getByRole("button", { name: "Remove" }).click();
  await expect(queued(page)).toHaveText([/one, edited/]);
});

test("Send now stops the turn and sends that message next", async ({ page }) => {
  await open(page, "queue-only");
  await run(page);
  await type(page, "one");
  await type(page, "two");
  await queued(page).nth(1).getByRole("button", { name: "Send now" }).click();
  await expect(yours(page)).toHaveCount(3);
  await expectSent(page, ["endless", "two", "one"]);
});

test("Stop pauses the queue, and the next send resumes it", async ({ page }) => {
  await open(page, "queue-only");
  await run(page);
  await type(page, "one");
  await page.getByRole("button", { name: "Stop generating" }).click();
  await expect(assistant(page).first()).toHaveAttribute("data-status", "aborted");
  await expect(queued(page)).toHaveText([/one/]);
  await expect(yours(page)).toHaveCount(1);

  await type(page, "two");
  await expect(yours(page)).toHaveCount(3);
  await expectSent(page, ["endless", "one", "two"]);
});

test("a steer reads Steering until the run reads it, then as the person's turn", async ({ page }) => {
  await open(page, "queue");
  await run(page);
  await type(page, "text");
  const steer = yours(page).last();
  await expect(steer).toContainText("text");
  await expect(steer).toContainText("Steering");
  await expect(queued(page)).toHaveCount(0);

  await end(page);
  await expect(assistant(page).last()).toContainText("Here is a short answer");
  await expect(yours(page)).toHaveCount(2);
  await expect(yours(page).last()).not.toContainText("Steering");
});

test("Send's menu queues for later, and Stop and send sends next", async ({ page }) => {
  await open(page, "queue");
  await run(page);
  await prompt(page).fill("later");
  await page.getByRole("button", { name: "More ways to send" }).click();
  await page.getByRole("menuitem", { name: /Queue for later/ }).click();
  await expect(queued(page)).toHaveText([/later/]);

  await prompt(page).fill("now");
  await page.getByRole("button", { name: "More ways to send" }).click();
  await page.getByRole("menuitem", { name: /Stop and send/ }).click();
  await expect(yours(page)).toHaveCount(3);
  await expectSent(page, ["endless", "now", "later"]);
});

test("without queue, the composer has no Queue", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=chat");
  await expect(prompt(page)).toBeVisible();
  await expect(page.locator('[data-slot="kind-queue"]')).toHaveCount(0);
});

// The chat reads `ready` while an approval waits, but the turn isn't over: a new prompt would race the paused run.
test("while an approval waits, Send queues, and the message goes once the turn is answered", async ({
  page,
}) => {
  await open(page, "queue-only");
  await type(page, "approval");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await expect(tool).toHaveAttribute("data-status", "awaiting-input");
  await prompt(page).fill("next");
  await expect(send(page)).toHaveText("Queue");
  await expect(page.getByRole("button", { name: /^Stop/ })).toHaveCount(0);
  await prompt(page).press("Enter");
  await expect(queued(page)).toHaveText([/next/]);
  await expect(yours(page)).toHaveCount(1);

  await tool.getByRole("button", { name: "Approve" }).click();
  await expect(yours(page)).toHaveCount(2);
  await expectSent(page, ["approval", "next"]);
  await expect(queued(page)).toHaveCount(0);
});

test("without a queue, the composer waits for the approval's answer", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=chat");
  await type(page, "approval");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await expect(tool).toHaveAttribute("data-status", "awaiting-input");
  // The prompt keeps its focus and draft; Enter doesn't send until the approval is answered.
  await prompt(page).fill("next");
  await prompt(page).press("Enter");
  await expect(prompt(page)).toBeFocused();
  await expect(prompt(page)).toHaveText("next");
  await expect(yours(page)).toHaveCount(1);
  await tool.getByRole("button", { name: "Approve" }).click();
  await expect(assistant(page)).toContainText("Merged branches are cleaned up.");
  await prompt(page).press("Enter");
  await expect(yours(page)).toHaveCount(2);
});

test("with steer too, an approval's wait offers only Queue, on Enter", async ({ page }) => {
  await open(page, "queue");
  await type(page, "approval");
  await expect(assistant(page).locator('[data-slot="kind-tool"]')).toHaveAttribute(
    "data-status",
    "awaiting-input",
  );
  await prompt(page).fill("next");
  await expect(send(page)).toHaveText("Queue");
  await expect(send(page)).toHaveAttribute("aria-keyshortcuts", "Enter");
  await expect(page.getByRole("button", { name: "More ways to send" })).toHaveCount(0);
});
