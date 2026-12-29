import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";

type Draft = { text: string };
type Testing = typeof import("../../../packages/agent-ui/src/core/testing.js");
type Page$ = Window & {
  kindTesting: Pick<Testing, "openTrigger" | "pickTriggerItem" | "triggerItems">;
  kindComposer: { submissions: { draft: Draft }[] };
};

const TESTING = fileURLToPath(new URL("../../../packages/agent-ui/src/core/testing.ts", import.meta.url));
const EDITOR = '[role="textbox"][aria-label="Prompt"]';

// What a host's suite does: load the helpers into the page, then drive the menus through them.
const open = async (page: Page) => {
  await page.goto("/?c=composer&case=full");
  await expect(page.getByRole("textbox", { name: "Prompt" })).toBeVisible();
  await page.addScriptTag({
    type: "module",
    content: `import { installTestHooks } from "/@fs${TESTING}"; installTestHooks();`,
  });
  await page.waitForFunction(() => "kindTesting" in window);
};
const token = (page: Page) =>
  page.getByRole("textbox", { name: "Prompt" }).locator('[data-slot="token-input-token"]');

test("the testing helpers pick a nested mention without a person's keys", async ({ page }) => {
  await open(page);
  await page.evaluate((editor) => (window as unknown as Page$).kindTesting.openTrigger(editor, "@"), EDITOR);
  await expect(page.getByRole("group", { name: "People" }).getByRole("option")).toHaveCount(3);
  expect(
    await page.evaluate(
      (editor) => (window as unknown as Page$).kindTesting.triggerItems(editor).map(({ label }) => label),
      EDITOR,
    ),
  ).toContain("Files");

  await page.evaluate(async (editor) => {
    const { kindTesting } = window as unknown as Page$;
    await kindTesting.pickTriggerItem(editor, "Files");
    await kindTesting.pickTriggerItem(editor, "README.md");
  }, EDITOR);
  await expect(token(page)).toHaveText("README.md");
});

test("the testing helpers pick a slash command at the start of a draft", async ({ page }) => {
  await open(page);
  await page.evaluate(async (editor) => {
    const { kindTesting } = window as unknown as Page$;
    await kindTesting.openTrigger(editor, "/", "stat");
    await kindTesting.pickTriggerItem(editor, "status");
  }, EDITOR);
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as Page$).kindComposer.submissions.map(({ draft }) => draft.text),
      ),
    )
    .toEqual([expect.stringContaining("[@status](command:status)")]);
});

test("a missing item fails with what the menu lists", async ({ page }) => {
  await open(page);
  const error = await page.evaluate(async (editor) => {
    const { kindTesting } = window as unknown as Page$;
    await kindTesting.openTrigger(editor, "/");
    return kindTesting.pickTriggerItem(editor, "nothing", { timeout: 100 }).then(
      () => "",
      (reason: Error) => reason.message,
    );
  }, EDITOR);
  expect(error).toMatch(/No item "nothing" to pick\. The menu holds: summarize, explain/);
});
