import { expect, type Page, test } from "@playwright/test";

// With `branches`, edit and regenerate keep the versions they replace, through the AI SDK's own
// `sendMessage({ messageId })`, `regenerate` and `setMessages`.
const send = async (page: Page, text: string) => {
  const prompt = page.getByRole("textbox", { name: "Prompt" });
  await prompt.fill(text);
  await prompt.press("Enter");
};

const edit = async (page: Page, text: string) => {
  const question = page.getByRole("article", { name: "Your message" });
  await question.hover();
  await question.getByRole("button", { name: "Edit" }).click();
  const editor = question.getByRole("textbox", { name: "Edit message" });
  await editor.fill(text);
  await editor.press("Enter");
};

const answer = (page: Page) => page.getByRole("article", { name: "Assistant message" });

test("editing twice keeps three versions to step through, each with its own answer", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=branches");
  await send(page, "text");
  await expect(answer(page)).toContainText("Here is a short answer");
  const question = page.getByRole("article", { name: "Your message" });
  // One version: no switcher yet.
  await expect(question.getByRole("group", { name: "Versions" })).toHaveCount(0);

  await edit(page, "reasoning");
  await expect(answer(page)).toHaveAttribute("data-status", "complete");
  await edit(page, "sources");
  await expect(answer(page)).toHaveAttribute("data-status", "complete");
  await expect(page.getByRole("article")).toHaveCount(2);

  const versions = question.getByRole("group", { name: "Versions" });
  await expect(versions).toContainText("3 of 3");
  await question.hover();
  await versions.getByRole("button", { name: "Previous version" }).click();
  await expect(versions).toContainText("2 of 3");
  await expect(question).toContainText("reasoning");
  await versions.getByRole("button", { name: "Previous version" }).click();
  await expect(versions).toContainText("1 of 3");
  await expect(question).toContainText("text");
  // The first version's answer came back with it.
  await expect(answer(page)).toContainText("Here is a short answer");
  await expect(versions.getByRole("button", { name: "Previous version" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await versions.getByRole("button", { name: "Next version" }).click();
  await expect(versions).toContainText("2 of 3");
  await expect(question).toContainText("reasoning");
});

test("regenerating keeps the answer before, and switching waits for the run to end", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=branches");
  await send(page, "text");
  await expect(answer(page)).toHaveAttribute("data-status", "complete");
  await answer(page).hover();
  await answer(page).getByRole("button", { name: "Regenerate" }).click();
  await expect(answer(page)).toHaveAttribute("data-status", "complete");
  const responses = answer(page).getByRole("group", { name: "Responses" });
  await expect(responses).toContainText("2 of 2");
  // The row stays through a switch, so the keyboard keeps its place.
  const previous = responses.getByRole("button", { name: "Previous response" });
  await previous.focus();
  await page.keyboard.press("Enter");
  await expect(responses).toContainText("1 of 2");
  await expect(responses.getByRole("button", { name: "Previous response" })).toBeFocused();

  await send(page, "endless");
  const first = answer(page).first();
  const next = first.getByRole("button", { name: "Next response" });
  await expect(next).toHaveAttribute("aria-disabled", "true");
  await next.click({ force: true });
  await expect(first.getByRole("group", { name: "Responses" })).toContainText("1 of 2");
  await page.evaluate(() => (window as unknown as { kindAiChat: { end(): void } }).kindAiChat.end());
  await expect(answer(page).last()).toHaveAttribute("data-status", "complete");
  await expect(next).not.toHaveAttribute("aria-disabled", "true");
});

test("without branches, Edit and Regenerate replace, with no switcher", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=chat");
  await send(page, "text");
  await expect(answer(page)).toHaveAttribute("data-status", "complete");
  await answer(page).getByRole("button", { name: "Regenerate" }).click();
  await expect(answer(page)).toHaveAttribute("data-status", "complete");
  await expect(answer(page)).toHaveCount(1);
  await expect(page.locator("[data-slot=kind-message-branch-label]")).toHaveCount(0);
});

test("Edit and Regenerate work on rows the virtualized list dropped and brought back", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=branches-history-1000");
  await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-following", "");
  const viewport = page.locator('[data-slot="kind-conversation-viewport"]');
  const question = page.getByRole("article", { name: "Your message" }).last();
  const shown = await question.elementHandle();
  // Away to the start, where the newest person's message isn't rendered, and back.
  await viewport.evaluate((el) => {
    el.scrollTop = 0;
  });
  await expect.poll(() => shown?.evaluate((el) => el.isConnected)).toBe(false);
  await viewport.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(question).toBeInViewport();

  await question.hover();
  await question.getByRole("button", { name: "Edit" }).click();
  const editor = question.getByRole("textbox", { name: "Edit message" });
  await editor.fill("text");
  await editor.press("Enter");
  const reply = answer(page).last();
  await expect(reply).toContainText("Here is a short answer");
  await expect(reply).toHaveAttribute("data-status", "complete");
  await expect(question.getByRole("group", { name: "Versions" })).toContainText("2 of 2");

  await reply.hover();
  await reply.getByRole("button", { name: "Regenerate" }).click();
  await expect(reply).toHaveAttribute("data-status", "complete");
  await expect(reply.getByRole("group", { name: "Responses" })).toContainText("2 of 2");
});

test("editing keeps the message's files in view, says where its replies go, and sends the files again", async ({
  page,
}) => {
  await page.goto("/?c=ai-sdk-chat&case=branches-file");
  const question = page.getByRole("article", { name: "Your message" });
  await question.hover();
  await question.getByRole("button", { name: "Edit" }).click();
  const editor = question.getByRole("textbox", { name: "Edit message" });
  await expect(editor).toHaveAccessibleDescription("1 reply stays on the old branch");
  await expect(question).toContainText("1 reply stays on the old branch");
  await expect(question.getByRole("list", { name: "Files" })).toContainText("notes.txt");
  await editor.fill("text");
  await editor.press("Enter");
  await expect(answer(page)).toContainText("Here is a short answer");
  await expect(question.getByRole("list", { name: "Files" })).toContainText("notes.txt");

  await page.goto("/?c=ai-sdk-chat&case=file");
  await question.hover();
  await question.getByRole("button", { name: "Edit" }).click();
  await expect(question.getByRole("textbox", { name: "Edit message" })).toHaveAccessibleDescription(
    "1 reply will be removed",
  );
});
