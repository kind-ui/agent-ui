import { expect, type Page, test } from "@playwright/test";

// Wave 8 spec §2.2: under each answer that changed files, one folded Change Review of the turn's files.

const send = async (page: Page, variant: string) => {
  await page.goto(`/?c=ai-sdk-chat&case=${variant}`);
  const prompt = page.getByRole("textbox", { name: "Prompt" });
  await prompt.fill("Fix sign in.");
  await prompt.press("Enter");
  return page.getByRole("article", { name: "Assistant message" });
};

const review = (page: Page) => page.getByRole("region", { name: "Review changes" });

test("a turn that edits, writes and patches files shows one row with its files and counts", async ({
  page,
}) => {
  const answer = await send(page, "harness-changes");
  await expect(answer).toHaveAttribute("data-status", "complete");
  const row = answer.getByRole("region", { name: "Review changes" });
  await expect(row).toHaveCount(1);
  await expect(row.getByRole("heading", { level: 3 })).toHaveText("3 files changed");
  await expect(row.locator('[data-change-review-part="counts"]')).toContainText("6 additions");
  // Folded, it mounts no list or lines.
  await expect(row.getByRole("tree")).toHaveCount(0);
  await expect(row.getByRole("button", { name: "Review" })).toHaveAttribute("aria-expanded", "false");
});

test("Review opens the files under the turn, and Escape folds them and returns focus to Review", async ({
  page,
}) => {
  const answer = await send(page, "harness-changes");
  const row = answer.getByRole("region", { name: "Review changes" });
  const button = row.getByRole("button", { name: "Review" });
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  const tree = row.getByRole("tree", { name: "Changed files" });
  await expect(tree.getByRole("treeitem", { name: /^sign-in\.ts/ })).toHaveAccessibleName(
    "sign-in.ts 2 additions modified",
  );
  await expect(tree.getByRole("treeitem", { name: /^session\.ts/ })).toBeVisible();
  await expect(tree.getByRole("treeitem", { name: /^errors\.ts/ })).toBeVisible();
  // An edit's snippet numbers nothing real, so the merged file shows no line numbers.
  await expect(row.locator('[data-slot$="diff-viewport"]').first()).not.toHaveAttribute(
    "data-line-numbers",
    "",
  );
  await tree.getByRole("treeitem", { name: /^session\.ts/ }).focus();
  await page.keyboard.press("Escape");
  await expect(row.getByRole("tree")).toHaveCount(0);
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute("aria-expanded", "false");
});

test("changes={false} shows no row", async ({ page }) => {
  const answer = await send(page, "harness-changes-off");
  await expect(answer).toHaveAttribute("data-status", "complete");
  await expect(answer.locator('[data-slot$="diff"]').first()).toBeAttached();
  await expect(review(page)).toHaveCount(0);
});

test("the host's files win over the turn's, and a decision shows once its call resolves", async ({
  page,
}) => {
  const answer = await send(page, "harness-changes-host");
  const row = answer.getByRole("region", { name: "Review changes" });
  await expect(row.getByRole("heading", { level: 3 })).toHaveText("2 files changed");
  const review = row.getByRole("button", { name: "Review" });
  await review.click();
  await expect(row.getByRole("treeitem", { name: /^host\.md/ })).toBeVisible();
  // Escape on the Diff's own question closes only the question, not the review.
  await row.getByRole("button", { name: "Undo all" }).click();
  await expect(row.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(row.getByRole("button", { name: "Cancel" })).toHaveCount(0);
  await expect(review).toHaveAttribute("aria-expanded", "true");
  await row.getByRole("button", { name: "Keep all" }).click();
  await expect(row.locator('[data-slot$="diff-summary-outcome"]')).toHaveText("2 kept");
});

test("the row shows only once the turn has finished, so nothing moves while it streams", async ({ page }) => {
  const answer = await send(page, "harness-changes-held");
  await expect(answer.getByText("Sign in now refuses a missing user.")).toBeVisible();
  await expect(review(page)).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { kindAiChat: { release(): void } }).kindAiChat.release());
  await expect(answer).toHaveAttribute("data-status", "complete");
  await expect(review(page)).toHaveCount(1);
});
