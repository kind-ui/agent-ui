import { expect, test } from "@playwright/test";

// With `group`, a turn's work folds into one Step Group line, read from its parts and `metadata` alone.
test("a finished turn's work is one line that names it and how long it took", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=grouped");
  const answer = page.getByRole("article", { name: "Assistant message" });
  const line = answer.getByRole("button", { name: "Ran npm test and edited src/sign-in.ts, 4 min" });
  await expect(line).toHaveAttribute("aria-expanded", "false");
  // The answer after the work stays out of the fold; the work inside it is hidden.
  await expect(answer.getByText("The tests pass.")).toBeVisible();
  await expect(answer.getByText("Running the tests first.")).toBeHidden();
  await expect(answer.locator("[data-slot=kind-terminal]").first()).toBeHidden();

  await line.click();
  await expect(line).toHaveAttribute("aria-expanded", "true");
  await expect(answer.getByText("Running the tests first.")).toBeVisible();
  await expect(answer.locator("[data-slot=kind-terminal]")).toHaveCount(2);
});

test("a coding agent's run stays open while it needs you, its steps counted by kind", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=grouped-harness-claude-code");
  const prompt = page.getByRole("textbox", { name: "Prompt" });
  await prompt.fill("Fix sign in.");
  await prompt.press("Enter");
  const answer = page.getByRole("article", { name: "Assistant message" });
  await expect(answer).toHaveAttribute("data-status", "complete");
  // The run ends on a question, so the line stays open on it rather than folding.
  const line = answer.getByRole("button", { name: /, 1 waiting$/ });
  await expect(line).toHaveAttribute("aria-expanded", "true");
  await expect(answer.locator("[data-slot=kind-question]")).toBeVisible();
});

test("without group, a turn's tools show as they did", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=tools");
  const answer = page.getByRole("article", { name: "Assistant message" });
  await expect(answer.locator("[data-slot=kind-terminal]")).toBeVisible();
  await expect(answer.locator("[data-slot=kind-step-group]")).toHaveCount(0);
});
