import { expect, type Page, test } from "@playwright/test";
import { layerOf } from "../layer.js";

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

  const gap = await minimap(page).evaluate((el) => {
    const box = el.getBoundingClientRect();
    const x = box.x + box.width / 2;
    for (let offset = 1; offset < 20; offset++) {
      const y = box.y + offset;
      if (el.ownerDocument.elementFromPoint(x, y) === el) return { x, y };
    }
    throw new Error("No bare track between the first marks");
  });
  await page.mouse.click(gap.x, gap.y);
  await expect.poll(() => viewport(page).evaluate((el) => el.scrollTop)).toBeLessThan(200);
  await expect.poll(windowTop).toBeLessThan(0.1);
  await expect(page.getByRole("article", { name: "Your message" }).first()).toBeVisible();
});

test("turn marks preview the prompt and answer on hover and keyboard focus", async ({ page }) => {
  await open(page);
  const last = minimap(page).getByRole("button", { name: "Jump to Run the tests and fix sign in." });
  const preview = page.getByRole("tooltip");
  await last.hover();
  await expect(preview).toContainText("Running the tests first.");
  await page.keyboard.press("Escape");
  await expect(preview).toHaveCount(0);
  await page.mouse.move(0, 0);
  await last.focus();
  await expect(preview).toContainText("Run the tests and fix sign in.");
  await page.keyboard.press("Home");
  const first = minimap(page).getByRole("button").first();
  await expect(first).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(minimap(page).getByRole("button").nth(1)).toBeFocused();
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await expect.poll(() => viewport(page).evaluate((el) => el.scrollTop)).toBeLessThan(200);
});

test("a standalone minimap uses the host's turn offsets, preview and scroll callback", async ({ page }) => {
  await page.goto("/?c=conversation&case=host-scroller");
  const rail = page.locator("[data-slot=kind-follow-minimap]");
  const first = rail.getByRole("button", { name: "Jump to First turn" });
  await first.hover();
  await expect(page.getByRole("tooltip")).toContainText("Opening reply");
  await first.focus();
  await page.keyboard.press("ArrowDown");
  await expect(rail.getByRole("button", { name: "Jump to Next turn" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.locator("[data-host-scroller]").evaluate((el) => el.scrollTop)).toBe(48);
  await expect(page.getByRole("button", { name: "Jump to latest" })).toBeVisible();
});

test("a standalone minimap rescales when host rows arrive and clears on disconnect", async ({
  page,
}, testInfo) => {
  test.skip(
    layerOf(testInfo) !== "web",
    "The Web fixture appends sibling rows and disconnects the viewport.",
  );
  await page.goto("/?c=conversation&case=host-scroller");
  const rail = page.locator("[data-slot=kind-follow-minimap]");
  const turn = rail.getByRole("button", { name: "Jump to Next turn" });
  const offset = () =>
    turn.evaluate((el) => Number.parseFloat(el.style.getPropertyValue("--kind-minimap-mark")));
  await expect.poll(offset).toBeCloseTo(20);
  await page.getByRole("button", { name: "Append" }).click();
  await expect.poll(offset).toBeCloseTo((48 / 264) * 100);
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(rail.getByRole("button")).toHaveCount(0);
  await expect
    .poll(() => rail.evaluate((el) => el.style.getPropertyValue("--kind-conversation-window-size")))
    .toBe("");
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
