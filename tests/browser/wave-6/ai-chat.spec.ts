import { expect, type Page, test } from "@playwright/test";

type Fixture = { kindAiChat: { failNext(message?: string): void; push(text: string): void } };

const assistant = (page: Page) => page.getByRole("article", { name: "Assistant message" });
const prompt = (page: Page) => page.getByRole("textbox", { name: "Prompt" });

const open = async (page: Page, variant = "chat") => {
  await page.goto(`/?c=ai-chat&case=${variant}`);
  await expect(prompt(page)).toBeVisible();
};

/** Sends a script's name, which the fixture's scripted model plays. */
const send = async (page: Page, script: string) => {
  await prompt(page).fill(script);
  await prompt(page).press("Enter");
  await expect(page.getByRole("article", { name: "Your message" }).last()).toContainText(script);
};

test("a sent prompt streams its answer as Markdown", async ({ page }) => {
  await open(page);
  await expect(page.getByText("Ask anything", { exact: true }).first()).toBeVisible();
  await send(page, "text");
  await expect(assistant(page)).toContainText("Here is a short answer in a few words.");
  await expect(assistant(page)).toHaveAttribute("data-status", "complete");
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible();
});

test("Stop ends the answer, which reads Stopped until the next send", async ({ page }) => {
  await open(page);
  await send(page, "endless");
  await expect(assistant(page)).toContainText("Thinking about");
  await page.getByRole("button", { name: /^(Stop generating|Cancel sending)$/ }).click();
  await expect(assistant(page)).toHaveAttribute("data-status", "aborted");
  await expect(assistant(page)).toContainText("Stopped");
  await send(page, "text");
  await expect(assistant(page).last()).toContainText("Here is a short answer");
  await expect(assistant(page).first()).not.toContainText("Stopped");
});

test("a failed request shows its error, and Retry sends it again", async ({ page }) => {
  await open(page);
  await page.evaluate(() => (window as unknown as Fixture).kindAiChat.failNext("Network error"));
  await send(page, "text");
  const failed = page.getByRole("article", { name: "Your message" });
  await expect(failed).toHaveAttribute("data-status", "error");
  await expect(failed).toContainText("Network error");
  await failed.getByRole("button", { name: "Retry" }).click();
  await expect(assistant(page)).toContainText("Here is a short answer in a few words.");
  await expect(failed).not.toHaveAttribute("data-status", "error");
});

test("reasoning streams, then collapses once the answer arrives", async ({ page }) => {
  await open(page);
  await send(page, "reasoning");
  await expect(assistant(page)).toContainText("Two branches are merged.");
  const thought = assistant(page).getByRole("button", { name: /^Thought/ });
  await expect(thought).toHaveAttribute("aria-expanded", "false");
  await thought.click();
  await expect(assistant(page)).toContainText("Check the branches first.");
});

test("a tool call streams its input, then completes and the model goes on", async ({ page }) => {
  await open(page);
  await send(page, "tool");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await expect(tool).toContainText("Read a file");
  await expect(tool).toHaveAttribute("data-status", "complete");
  await expect(assistant(page)).toContainText("Merged branches are cleaned up.");
});

test("a source renders under the answer, and a sent file above the prompt", async ({ page }) => {
  await open(page);
  await send(page, "sources");
  await expect(assistant(page).getByRole("button", { name: "Used 1 source" })).toBeVisible();

  await open(page, "file");
  const files = page.getByRole("list", { name: "Files" });
  await expect(files).toContainText("notes.txt");
  await expect(assistant(page)).toContainText("The notes say hello.");
});

test("Approve runs the tool, and the model goes on", async ({ page }) => {
  await open(page);
  await send(page, "approval");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await expect(tool).toHaveAttribute("data-status", "awaiting-input");
  await tool.getByRole("button", { name: "Approve" }).click();
  await expect(tool).toHaveAttribute("data-status", "complete");
  await expect(tool).toContainText("Approved");
  await expect(assistant(page)).toContainText("Merged branches are cleaned up.");
});

test("Deny keeps the tool from running, and says so", async ({ page }) => {
  await open(page);
  await send(page, "approval");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await tool.getByRole("button", { name: "Deny" }).click();
  await expect(tool).toHaveAttribute("data-status", "cancelled");
  await expect(tool).toContainText("Denied");
});

test("an approval shows the policy's reason, and an automatic denial says so", async ({ page }) => {
  await open(page);
  await send(page, "approval");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await expect(tool).toContainText("Deletes a branch on the remote");
  await expect(tool.getByRole("button", { name: /^Always allow/ })).toHaveCount(0);

  await send(page, "denial");
  const refused = assistant(page).last().locator('[data-slot="kind-tool"]');
  await expect(refused).toHaveAttribute("data-status", "cancelled");
  await expect(refused).toContainText("Denied automatically");
});

test("Always allow approves, and the server approves the next call itself", async ({ page }) => {
  await open(page);
  await send(page, "always");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await tool.getByRole("button", { name: "Always allow search_docs in this chat" }).click();
  await expect(tool).toHaveAttribute("data-status", "complete");
  await expect(tool).toContainText("Always allowed search_docs in this chat");

  await send(page, "always");
  const next = assistant(page).last().locator('[data-slot="kind-tool"]');
  await expect(next).toHaveAttribute("data-status", "complete");
  await expect(next).toContainText("Approved automatically");
  await expect(next.getByRole("button", { name: "Approve" })).toHaveCount(0);
});

test("a request past its deadline reads Expired, and the run goes on", async ({ page }) => {
  await page.clock.install();
  await open(page, "expiry");
  await send(page, "approval");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await expect(tool).toContainText("Decide in 1 min");
  await page.clock.fastForward(61_000);
  await expect(tool).toContainText("Expired before a decision");
  await expect(tool).not.toContainText("Denied");
  await expect(assistant(page)).toContainText("Merged branches are cleaned up.");
});

test("a turn that fails after Approve continues on Retry without asking again", async ({ page }) => {
  await open(page);
  await send(page, "approval");
  await page.evaluate(() => (window as unknown as Fixture).kindAiChat.failNext("Network error"));
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await tool.getByRole("button", { name: "Approve" }).click();
  await expect(assistant(page)).toHaveAttribute("data-status", "error");
  await expect(tool).toContainText("Approved");
  await assistant(page).getByRole("button", { name: "Retry" }).click();
  await expect(assistant(page)).toContainText("Merged branches are cleaned up.");
  await expect(assistant(page)).toHaveCount(1);
  await expect(tool.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await expect(tool).toContainText("Approved");
});
