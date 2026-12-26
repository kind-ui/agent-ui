import { expect, type Page, test } from "@playwright/test";

// `timeline`: forty messages and a folded run, with a minimap, a checkpoint above each of the person's messages, and
// the run titled by how long it took.
const open = async (page: Page) => {
  await page.goto("/?c=ai-sdk-chat&case=timeline");
  await expect(page.getByRole("textbox", { name: "Prompt" })).toBeVisible();
};

const minimap = (page: Page) => page.locator("[data-slot=kind-conversation-minimap]");
const viewport = (page: Page) => page.locator("[data-slot=kind-conversation-viewport]");

test("the minimap draws the chat to scale, and a press on it moves there", async ({ page }) => {
  await open(page);
  await expect(minimap(page)).toBeVisible();
  await expect(minimap(page)).toHaveAttribute("aria-hidden", "true");
  // The lines and the window are inline custom properties, written once a frame.
  await expect
    .poll(() =>
      minimap(page).evaluate((el) => el.style.getPropertyValue("--kind-conversation-minimap-lines")),
    )
    .toContain("linear-gradient");
  const windowTop = () =>
    minimap(page).evaluate((el) => Number(el.style.getPropertyValue("--kind-conversation-window-top")));
  // The chat opens at its end, so the window sits at the bottom.
  await expect.poll(windowTop).toBeGreaterThan(0.8);

  const box = await minimap(page).boundingBox();
  if (!box) throw new Error("The minimap has no box");
  await page.mouse.click(box.x + box.width / 2, box.y + 2);
  await expect.poll(() => viewport(page).evaluate((el) => el.scrollTop)).toBeLessThan(200);
  await expect.poll(windowTop).toBeLessThan(0.1);
  await expect(page.getByRole("article", { name: "Your message" }).first()).toBeVisible();
});

test("a finished run folds into one line that says how long it worked", async ({ page }) => {
  await open(page);
  const answer = page.getByRole("article", { name: "Assistant message" }).last();
  const line = answer.getByRole("button", { name: "Worked for 4 min, 3 steps" });
  await expect(line).toHaveAttribute("aria-expanded", "false");
  await expect(answer.getByText("The tests pass.")).toBeVisible();
  await line.click();
  await expect(line).toHaveAttribute("aria-expanded", "true");
  await expect(answer.locator("[data-slot=kind-terminal]")).toHaveCount(2);
});

test("a checkpoint takes the chat back to before a message, and gives its text back to edit", async ({
  page,
}) => {
  await open(page);
  const row = page
    .locator("[data-slot=kind-conversation-row]")
    .filter({ hasText: "Run the tests and fix sign in." });
  const checkpoint = row.locator("[data-slot=kind-checkpoint]");
  await expect(checkpoint).toHaveCount(1);
  // Quiet until the row is hovered or holds focus.
  await expect(checkpoint).toHaveCSS("opacity", "0");
  await row.hover();
  await expect(checkpoint).toHaveCSS("opacity", "1");
  await checkpoint.getByRole("button", { name: "Restore checkpoint" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Restore to this point?" });
  await expect(dialog).toContainText("1 later message");
  await dialog.getByRole("button", { name: "Restore", exact: true }).click();

  await expect(page.getByRole("log").getByText("Run the tests and fix sign in.")).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Prompt" })).toHaveText("Run the tests and fix sign in.");
  await expect(page.getByRole("textbox", { name: "Prompt" })).toBeFocused();
});
