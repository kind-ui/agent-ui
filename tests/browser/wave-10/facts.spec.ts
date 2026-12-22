import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { isWebElements, layerOf } from "../layer.js";

type Fixture = {
  kindHost: { add: () => void; edit: () => void };
  kindServerMarkup?: string;
  kindClientMarkup?: string;
  kindHydrationErrors?: string[];
};

const facts = (page: Page) => page.locator('[data-slot="kind-facts"]');
const rows = (page: Page) => page.locator('[data-slot="kind-facts-item"]');

test("each fact is a term and its definition in a description list, with its hint after the value", async ({
  page,
}) => {
  await page.goto("/?c=facts&case=all");
  await expect(facts(page)).toHaveJSProperty("tagName", "DL");
  await expect(facts(page)).toHaveAttribute("data-columns", "1");
  await expect(rows(page)).toHaveCount(5);
  await expect(page.locator("dl > div > dt")).toHaveText([
    "Weight",
    "Battery life",
    "Display",
    "Ports",
    "Price",
  ]);
  await expect(rows(page).first().locator("dd")).toHaveText(["1.24 kg", "With the battery in"]);
  await expect(rows(page).nth(1).locator("dd")).toHaveText(["18 hours"]);
  await expect(rows(page).last().locator('[data-slot="kind-facts-hint"]')).toHaveText("Before tax");
  // Text-exact in every layer: no whitespace between the parts that a template might keep.
  expect(await facts(page).evaluate((list) => list.textContent)).toBe(
    "Weight1.24 kgWith the battery inBattery life18 hoursDisplay13.6 in, 2560 × 1664" +
      "Ports2 × Thunderbolt 4, MagSafe 3Price$1,099Before tax",
  );
  const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
  expect(violations).toEqual([]);
});

test("two columns sit side by side, and fall back to one on a narrow screen", async ({ page }) => {
  await page.goto("/?c=facts&case=two");
  await expect(facts(page)).toHaveAttribute("data-columns", "2");
  const tops = async () =>
    rows(page).evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
  const [first, second] = await tops();
  expect(second).toBe(first);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect.poll(async () => (await tops())[1]).toBeGreaterThan(first ?? 0);
  const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
  expect(violations).toEqual([]);
});

test("a fact added or changed keeps the other rows' elements", async ({ page }) => {
  await page.goto("/?c=facts&case=all");
  await rows(page)
    .first()
    .evaluate((row) => {
      (window as unknown as { kindFirstRow: Element }).kindFirstRow = row;
    });
  await page.evaluate(() => (window as unknown as Fixture).kindHost.add());
  await expect(rows(page)).toHaveCount(6);
  await expect(rows(page).last().locator("dt")).toHaveText("Colors");
  await page.evaluate(() => (window as unknown as Fixture).kindHost.edit());
  await expect(rows(page).nth(1).locator("dd")).toHaveText("20 hours");
  const kept = await rows(page)
    .first()
    .evaluate((row) => (window as unknown as { kindFirstRow: Element }).kindFirstRow === row);
  expect(kept).toBe(true);
});

test("server markup equals the markup once hydrated", async ({ page }, testInfo) => {
  test.skip(
    layerOf(testInfo) !== "react",
    "React renders server markup here; hydration.spec.ts covers the others",
  );
  await page.goto("/?c=facts&case=hydrate");
  await page.waitForFunction(() => (window as unknown as Fixture).kindClientMarkup !== undefined);
  const { kindServerMarkup, kindClientMarkup, kindHydrationErrors } = await page.evaluate(() => {
    const { kindServerMarkup, kindClientMarkup, kindHydrationErrors } = window as unknown as Fixture;
    return { kindServerMarkup, kindClientMarkup, kindHydrationErrors };
  });
  expect(kindServerMarkup).toContain("1.24 kg");
  expect(kindClientMarkup).toBe(kindServerMarkup);
  expect(kindHydrationErrors).toEqual([]);
});

test("a list written inside the element, or one cleared, is drawn again from items", async ({
  page,
}, testInfo) => {
  test.skip(!isWebElements(testInfo), "web elements draw their own list");
  await page.goto("/?c=facts&case=all");
  const written = await page.evaluate(() => {
    const element = document.createElement("kind-facts") as HTMLElement & { items: unknown };
    element.innerHTML = '<dl><div><dt data-slot="kind-facts-label">A</dt><dd>1</dd></div></dl>';
    element.items = [{ label: "A", value: "1" }];
    document.body.append(element);
    return element.querySelectorAll("dt").length;
  });
  expect(written).toBe(1);
  await facts(page)
    .first()
    .evaluate((list) => list.replaceChildren());
  await page.evaluate(() => (window as unknown as Fixture).kindHost.edit());
  await expect(page.locator("#facts dt")).toHaveText(["Weight", "Battery life", "Display", "Ports", "Price"]);
});
