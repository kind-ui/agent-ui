import { expect, type Page, test } from "@playwright/test";

// Each variant's transport replays a recorded `HarnessAgent` run in its harness's tool shapes, shown through
// `harnessTools()`.
const play = async (page: Page, harness: string) => {
  await page.goto(`/?c=ai-sdk-chat&case=harness-${harness}`);
  const prompt = page.getByRole("textbox", { name: "Prompt" });
  await prompt.fill("Fix sign in.");
  await prompt.press("Enter");
  const answer = page.getByRole("article", { name: "Assistant message" });
  await expect(answer).toHaveAttribute("data-status", "complete");
  return answer;
};

test("a Claude Code run shows a Terminal, a Diff, a Plan, a Subagent, a compaction row and a Question", async ({
  page,
}) => {
  const answer = await play(page, "claude-code");
  await expect(answer.getByRole("group", { name: /^Read src\/sign-in\.ts/ })).toBeVisible();
  await expect(answer.getByRole("group", { name: /^Searched for signIn/ })).toBeVisible();
  await expect(answer.locator("[data-slot=kind-terminal]")).toContainText("npm test");
  await expect(answer.locator("[data-slot=kind-terminal]")).toContainText("12 passing");

  // The todo list the agent rewrote is one line; the newest is the Plan, done and folded.
  await expect(answer.getByRole("group", { name: /^Plan, 1 of 3 done/ })).toBeVisible();
  const plan = answer.locator("[data-slot=kind-plan]");
  await expect(plan).toHaveCount(1);
  await plan.getByRole("button", { name: "Plan 3 of 3" }).click();
  await expect(plan.getByRole("listitem")).toHaveText([
    /Read sign in/,
    /Guard a missing user/,
    /Run the tests/,
  ]);

  await answer
    .getByRole("group", { name: /^Edited src\/sign-in\.ts/ })
    .getByRole("button")
    .first()
    .click();
  await expect(answer.locator("[data-slot=kind-diff]")).toContainText(
    'if (!user) throw new Error("No user");',
  );

  await expect(answer.getByRole("group", { name: /^Review the change/ })).toBeVisible();
  await expect(answer.locator("[data-slot=kind-subagent]")).toContainText("The guard is correct.");

  const summary = answer.getByText("Fixed sign in to guard a missing user; tests pass.");
  await expect(summary).toBeHidden();
  await answer.getByRole("button", { name: "Compacted the conversation" }).click();
  await expect(summary).toBeVisible();

  const question = answer.locator("[data-slot=kind-question]");
  await question.getByRole("radio", { name: "Yes, commit" }).check();
  await question.getByRole("button", { name: "Submit" }).click();
  await expect(question).toContainText("Answered");
  await expect(question).toContainText("Yes, commit");
});

test("an OpenCode run shows its free-string todos as a Plan and its write as a Diff", async ({ page }) => {
  const answer = await play(page, "opencode");
  const plan = answer.locator("[data-slot=kind-plan]");
  await expect(plan.getByRole("listitem")).toHaveText([
    /Add a changelog entry/,
    /Write the release notes/,
    /Tag the release/,
  ]);
  await expect(answer.getByRole("group", { name: /^Wrote CHANGELOG\.md/ })).toBeVisible();
  await expect(answer.locator("[data-slot=kind-terminal]")).toContainText("git status --short");
  await expect(answer.getByRole("group", { name: /^Found docs\/\*\*\/\*\.md/ })).toBeVisible();
  await expect(answer.getByRole("group", { name: /^Draft the release notes/ })).toBeVisible();
});

test("a Codex run shows its exit code, apply_patch across files and its file changes as rows", async ({
  page,
}) => {
  const answer = await play(page, "codex");
  await expect(answer.locator("[data-slot=kind-terminal]")).toContainText("Exit 1");
  await answer
    .getByRole("group", { name: /^Edited 2 files/ })
    .getByRole("button")
    .first()
    .click();
  const diff = answer.locator("[data-slot=kind-diff]");
  await expect(diff).toContainText("src/sign-in.ts");
  await expect(diff).toContainText("src/errors.ts");
  await expect(answer.getByRole("group", { name: /^Edited src\/sign-in\.ts/ })).toBeVisible();
  await expect(answer.getByRole("group", { name: /^Created src\/errors\.ts/ })).toBeVisible();
  await expect(
    answer.getByRole("group", { name: /^Searched the web for Error subclass instanceof/ }),
  ).toBeVisible();
});
