import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

type Fixture = { kindHost: { selected: { value: string; reason: string }[] } };

const content = (page: Page) => page.locator('#palette [data-slot="kind-picker-content"]');
const backdrop = (page: Page) => page.locator('#palette [data-slot="kind-picker-backdrop"]');
const search = (page: Page) => page.getByRole("combobox", { name: "Command palette" });
const options = (page: Page) => content(page).getByRole("option");
const option = (page: Page, name: string | RegExp) => content(page).getByRole("option", { name });
const selected = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindHost.selected);

const openPalette = async (page: Page) => {
  await page.goto("/?c=picker&case=palette");
  await page.locator("#editor").focus();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(search(page)).toBeFocused();
};

test("a shortcut opens the palette as a dialog over a backdrop, with no trigger", async ({ page }) => {
  await openPalette(page);
  await expect(page.locator('#palette [data-slot="kind-picker-trigger"]')).toHaveCount(0);
  await expect(content(page)).toHaveAttribute("role", "dialog");
  await expect(backdrop(page)).toBeVisible();
  await expect(search(page)).toHaveAttribute("placeholder", "Type a command…");
  const results = await new AxeBuilder({ page })
    .include('#palette [data-slot="kind-picker-content"]')
    .analyze();
  expect(results.violations).toEqual([]);
});

test("the empty search shows the recents, each shortcut as a chip and the option's aria-keyshortcuts", async ({
  page,
}) => {
  await openPalette(page);
  await expect(options(page)).toHaveText([/Open settings/, /src\/module-42\.ts/]);
  const settings = option(page, /Open settings/);
  await expect(settings).toHaveAttribute("aria-keyshortcuts", /\+,$/);
  await expect(settings.locator("[data-picker-shortcut]")).toBeVisible();
  await expect(settings.locator("[data-picker-shortcut]")).toHaveAttribute("aria-hidden", "true");
});

test("a toggle keeps the palette open and flips its check", async ({ page }) => {
  await openPalette(page);
  await search(page).fill("word wrap");
  await expect(option(page, /Word wrap/)).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("Enter");
  await expect(option(page, /Word wrap/)).toHaveAttribute("aria-checked", "true");
  await expect(search(page)).toBeFocused();
  expect(await selected(page)).toEqual([{ value: "wrap", reason: "item-press" }]);
});

test("running a command closes the palette and returns focus to the host's finalFocus", async ({ page }) => {
  await openPalette(page);
  await search(page).fill("new chat");
  await expect(option(page, /New chat/)).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(content(page)).toBeHidden();
  await expect(page.locator("#editor")).toBeFocused();
  expect(await selected(page)).toEqual([{ value: "new-chat", reason: "item-press" }]);
  // Running a command chooses nothing: no option is checked as the value.
  await page.keyboard.press("ControlOrMeta+k");
  await search(page).fill("new chat");
  await expect(option(page, /New chat/)).not.toHaveAttribute("aria-checked", "true");
});

test("a long list renders only the rows near view, and the arrow keys reach the last one", async ({
  page,
}) => {
  await openPalette(page);
  await search(page).fill("module");
  await expect(option(page, /src\/module-0\.ts/)).toBeVisible();
  // The virtual rows load the first time the list passes 100 rows, so the full list may show for a moment.
  await expect.poll(() => options(page).count()).toBeLessThan(40);
  await page.keyboard.press("ArrowUp");
  await expect(option(page, /src\/module-199\.ts/)).toBeVisible();
  await expect(search(page)).toHaveAttribute(
    "aria-activedescendant",
    (await option(page, /src\/module-199\.ts/).getAttribute("id")) ?? "",
  );
  await page.keyboard.press("Enter");
  await expect(page.locator("#editor")).toBeFocused();
  expect(await selected(page)).toEqual([{ value: "file-199", reason: "item-press" }]);
});

test("Escape closes the palette and returns focus to the host's finalFocus", async ({ page }) => {
  await openPalette(page);
  await page.keyboard.press("Escape");
  await expect(content(page)).toBeHidden();
  await expect(page.locator("#editor")).toBeFocused();
  expect(await selected(page)).toEqual([]);
});
