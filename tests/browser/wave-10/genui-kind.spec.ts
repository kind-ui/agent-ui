import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { snapshot } from "../agent-conformance.js";

// A basic surface holding the Kind catalog's blocks, which load on first use.
test.beforeEach(async ({ page }) => {
  await page.goto("/?c=genui&case=mixed");
  await expect(page.getByRole("table", { name: "Test runs" })).toBeVisible();
});

test("Table and Facts render inside a basic surface, from literal props and bound data", async ({ page }) => {
  await expect(page.getByRole("row")).toHaveCount(3);
  await expect(page.getByRole("cell", { name: "412" })).toBeVisible();
  const specs = page.locator("[data-slot=kind-facts]").first();
  await expect(specs).toContainText("Weight");
  await expect(specs).toContainText("1.24 kg");
  await expect(specs).toContainText("With the battery in");
});

test("a Kind block's malformed item is that block's error, and the blocks around it render", async ({
  page,
}) => {
  await expect(page.locator("[data-slot=kind-surface-error]")).toHaveText("This part couldn't be shown.");
  await expect(page.locator("[data-slot=kind-facts]")).toHaveCount(1);
  await expect(page.getByText("Still here")).toBeVisible();
});

test("the agent snapshot lists each Kind block as its own entry", async ({ page }) => {
  await expect
    .poll(async () => (await snapshot(page)).map((entry) => entry.component))
    .toEqual(expect.arrayContaining(["kind-surface", "kind-data-table"]));
  const entries = await snapshot(page);
  expect(entries.find((entry) => entry.component === "kind-data-table")?.label).toBe("Test runs");
  expect(entries.filter((entry) => entry.component === "kind-facts").length).toBe(1);
});

test("the mixed surface passes axe in light and dark", async ({ page }) => {
  await page.addStyleTag({ content: "html { background: var(--kind-color-surface); }" });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
    const { violations } = await new AxeBuilder({ page }).include("[data-slot=kind-surface]").analyze();
    expect(violations.map((violation) => violation.id)).toEqual([]);
  }
});
