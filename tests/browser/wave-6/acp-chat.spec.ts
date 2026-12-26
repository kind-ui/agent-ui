import { expect, test } from "@playwright/test";

test("ACP chat signs in without replaying and edits on a separate session", async ({ page }) => {
  await page.goto("/?c=acp-chat&case=chat");
  const prompt = page.getByRole("textbox", { name: "Prompt" });
  await prompt.fill("First version");
  await prompt.press("Enter");
  await expect(page.getByText("Sign in to the agent")).toBeVisible();
  const signIn = page.getByRole("button", { name: "Sign in", exact: true });
  await signIn.click();
  await expect(page.getByText("Sign-in failed. Try again.")).toBeVisible();
  await expect(prompt).not.toBeEditable();
  await signIn.click();
  const answer = page.getByRole("article", { name: "Assistant message" });
  await expect(answer).toHaveCount(0);
  await expect(prompt).toBeEditable();
  await prompt.fill("First version");
  await prompt.press("Enter");
  await expect(answer).toContainText("original: First version");

  const question = page.getByRole("article", { name: "Your message" });
  await question.hover();
  await question.getByRole("button", { name: "Edit" }).click();
  const editor = question.getByRole("textbox", { name: "Edit message" });
  await editor.fill("Second version");
  await editor.press("Enter");
  await expect(answer).toContainText("revision: Second version");
  await question.hover();
  await question.getByRole("button", { name: "Previous version" }).click();
  await expect(answer).toContainText("original: First version");
  await prompt.fill("Continue");
  await prompt.press("Enter");
  await expect(answer.last()).toContainText("original: Continue");
});
