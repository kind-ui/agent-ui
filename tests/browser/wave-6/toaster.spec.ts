import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const region = (page: Page) => page.getByRole("region", { name: "Notifications" });
const toasts = (page: Page) => region(page).locator('[data-slot="toast"]');
const toastNamed = (page: Page, name: string) => toasts(page).filter({ hasText: name });
const calls = (page: Page) =>
  page.evaluate(() => (window as unknown as { kindHost: { calls: string[] } }).kindHost.calls);
const press = (page: Page, id: string) => page.locator(`#${id}`).click();

test.beforeEach(async ({ page }) => {
  await page.goto("/?c=toaster&case=all");
});

test("each type shows its mark, and a plain toast has none", async ({ page }) => {
  await press(page, "saved");
  await press(page, "failed");
  await press(page, "upload");

  await expect(toastNamed(page, "Changes saved").locator("[data-toast-icon]")).toHaveAttribute(
    "data-status",
    "complete",
  );
  await expect(toastNamed(page, "Couldn't save").locator("[data-toast-icon]")).toHaveAttribute(
    "data-status",
    "error",
  );
  await expect(toastNamed(page, "Uploading").locator("[data-toast-icon]")).toHaveAttribute(
    "data-status",
    "running",
  );
  await expect(toastNamed(page, "Couldn't save")).toContainText("Check your connection, then try again.");

  await press(page, "archived");
  await expect(toastNamed(page, "Chat archived").locator("[data-toast-icon]")).toBeHidden();
});

test("an action runs and closes its toast, and Dismiss closes one without running anything", async ({
  page,
}) => {
  await press(page, "archived");
  await toastNamed(page, "Chat archived").getByRole("button", { name: "Undo" }).click();
  await expect(toasts(page)).toHaveCount(0);
  expect(await calls(page)).toEqual(["undo"]);

  await press(page, "saved");
  await toastNamed(page, "Changes saved").getByRole("button", { name: "Dismiss" }).click();
  await expect(toasts(page)).toHaveCount(0);
  expect(await calls(page)).toEqual(["undo"]);
});

test("a toast that can't be dismissed offers only its own buttons", async ({ page }) => {
  await press(page, "ask");
  const ask = toastNamed(page, "Replace the file?");
  await expect(ask.getByRole("button", { name: "Dismiss" })).toBeHidden();
  await ask.getByRole("button", { name: "Keep" }).click();
  await expect(toasts(page)).toHaveCount(0);
  expect(await calls(page)).toEqual(["keep"]);
});

test("an action with an href is a link", async ({ page }) => {
  await press(page, "link");
  await expect(toastNamed(page, "Report ready").getByRole("link", { name: "View" })).toHaveAttribute(
    "href",
    "#report",
  );
});

test("an updated toast's new action replaces the link, and keeps its label beside a mark while pending", async ({
  page,
}) => {
  await press(page, "link");
  await press(page, "retry");
  const toast = toastNamed(page, "Report not ready");
  await expect(toast.getByRole("link")).toHaveCount(0);
  const retry = toast.getByRole("button", { name: "Retry" });
  await retry.click();
  await expect(retry).toHaveAttribute("data-pending", "");
  await expect(retry.locator("[data-kind-pending-mark]")).toBeVisible();
  expect(await calls(page)).toEqual(["retry"]);
  expect(new URL(page.url()).hash).toBe("");
});

test("toasts stack, and F6 reaches them from the keyboard", async ({ page }) => {
  await page.goto("/?c=toaster&case=stack");
  await expect(toasts(page)).toHaveCount(3);
  // Collapsed, the toasts behind the newest keep only their edge.
  const heights = () => toasts(page).evaluateAll((els) => els.map((el) => (el as HTMLElement).offsetHeight));
  await expect.poll(async () => new Set(await heights()).size).toBe(1);

  await page.locator("#saved").focus();
  await page.keyboard.press("F6");
  await expect(region(page)).toHaveAttribute("data-expanded", "");
  await expect(toastNamed(page, "Couldn't save")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toasts(page)).toHaveCount(2);
});

test("the stack stays on screen at 390px and has no axe violations", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?c=toaster&case=stack");
  await expect(toasts(page)).toHaveCount(3);
  await region(page).hover();
  await expect(region(page)).toHaveAttribute("data-expanded", "");
  await expect
    .poll(async () => {
      const boxes = await toasts(page).evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().toJSON()),
      );
      return boxes.every((box) => box.left >= 0 && box.right <= 390 && box.top >= 0 && box.bottom <= 844);
    })
    .toBe(true);
  const { violations } = await new AxeBuilder({ page }).include('[data-slot="toast-region"]').analyze();
  expect(violations).toEqual([]);
});

test("reduced motion moves nothing", async ({ page }) => {
  await page.goto("/?c=toaster&case=reduced");
  await press(page, "saved");
  await expect(toasts(page)).toHaveCSS("transition-property", "opacity");
});
