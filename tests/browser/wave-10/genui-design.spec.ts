import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { isWebElements } from "../layer.js";

const example = (page: Page, name: string) => page.goto(`/?c=genui&case=example&name=${name}`);
const design = (page: Page, name: string) => page.goto(`/?c=genui&case=design&name=${name}`);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const text = (page: Page, words: string) =>
  page.locator("[data-slot=kind-surface-text]").filter({ hasText: words }).first();
const box = async (locator: Locator) => {
  await expect(locator).toBeVisible();
  return (await locator.boundingBox()) as { x: number; y: number; width: number; height: number };
};
const end = ({ x, width }: { x: number; width: number }) => x + width;
const phone = (page: Page) => page.setViewportSize({ width: 390, height: 800 });

test("a text action sits on its sentence's line in the sentence's size, with a 24px target", async ({
  page,
}) => {
  await example(page, "login-form");
  const link = button(page, "Sign up");
  const [ask, action] = [await box(text(page, "Don't have an account?")), await box(link)];
  expect(action.y).toBe(ask.y);
  expect(action.height).toBe(ask.height);
  const target = await link.evaluate((el) => {
    const { width, height } = getComputedStyle(el, "::before");
    return [Number.parseFloat(width), Number.parseFloat(height)];
  });
  expect(Math.min(...target)).toBeGreaterThanOrEqual(24);
  await link.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");
});

test("a form's submit spans its fields; buttons in a row keep their width, Back at the start and Continue at the end", async ({
  page,
}) => {
  await example(page, "login-form");
  const email = await box(page.getByRole("textbox", { name: "Email" }));
  expect(await box(button(page, "Sign in"))).toMatchObject({ x: email.x, width: email.width, height: 36 });
  await design(page, "multi-step");
  const wide = await box(button(page, "Continue"));
  await phone(page);
  const name = await box(page.getByRole("textbox", { name: "Full name" }));
  const [back, next] = [await box(button(page, "Back")), await box(button(page, "Continue"))];
  expect(next.width).toBe(wide.width);
  expect(back.x).toBe(name.x);
  expect(end(next)).toBeCloseTo(end(name), 0);
});

test("on a phone, figures stay whole and their columns line up with the headings", async ({ page }) => {
  await phone(page);
  await example(page, "financial-data-grid");
  const price = await box(text(page, "Price"));
  const cap = await box(text(page, "Market Cap"));
  for (const figure of ["$43,500.25", "$2,250.50", "$95.80"])
    expect(await box(text(page, figure))).toMatchObject({ x: price.x, height: 20 });
  for (const figure of ["$850,000,000,000.00", "$40,000,000,000.00"])
    expect(await box(text(page, figure))).toMatchObject({ x: cap.x, height: 20 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("on a phone, buttons that don't fit beside text go under it together, at the end", async ({ page }) => {
  await phone(page);
  await design(page, "wrapped-buttons");
  const [undo, details] = [await box(button(page, "Undo")), await box(button(page, "See the details"))];
  const note = await box(text(page, "Maya moved it"));
  expect(undo.y).toBeGreaterThan(note.y);
  expect(details.y).toBe(undo.y);
  const [other, review] = [
    await box(button(page, "Choose another workspace")),
    await box(button(page, "Review who gets access")),
  ];
  expect(review.y).toBeGreaterThan(other.y);
  expect(end(review)).toBeCloseTo(end(details), 0);
});

test("a field's label is tied to its control, and a whole chip is its option's target", async ({ page }) => {
  await design(page, "multi-step");
  await page.getByText("Full name", { exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Full name" })).toBeFocused();
  const party = page.getByRole("radiogroup", { name: "Party size" });
  const chip = party.getByRole("radio", { name: "5+" });
  expect((await box(chip)).height).toBe(28);
  await chip.click({ position: { x: 3, y: 14 } });
  await expect(chip).toBeChecked();
  await page.keyboard.press("ArrowLeft");
  await expect(party.getByRole("radio", { name: "4" })).toBeChecked();
});

test("headings start at the surface's level and step down in size by their #s", async ({ page }) => {
  await example(page, "markdown-text");
  await expect(page.getByRole("heading", { name: "Heading 1", level: 3 })).toHaveCSS("font-size", "18px");
  await expect(page.getByRole("heading", { name: "Markdown Rendering", level: 5 })).toHaveCSS(
    "font-size",
    "14px",
  );
});

const BASIC = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";
const show = async (page: Page, components: unknown[]) => {
  await page.addInitScript(
    (value) => Object.assign(window, { kindMessages: value }),
    [{ version: "1.0", createSurface: { surfaceId: "s", catalogId: BASIC, components } }],
  );
  await page.goto("/?c=genui&case=messages");
};

test("a heading in a quote or a list stays under the surface's level", async ({ page }) => {
  await show(page, [{ id: "root", component: "Text", text: "> # Quoted\n\n- # Item" }]);
  await expect(page.getByRole("heading", { level: 3 })).toHaveCount(2);
});

test("on a phone, a row of checkboxes wraps, and a button in a row's column keeps its width", async ({
  page,
}) => {
  await phone(page);
  const boxes = ["Email notifications", "Text message alerts", "Push notifications"];
  await show(page, [
    { id: "root", component: "Column", children: ["boxes", "sides"] },
    { id: "boxes", component: "Row", children: ["b0", "b1", "b2"] },
    ...boxes.map((label, index) => ({ id: `b${index}`, component: "CheckBox", label })),
    { id: "sides", component: "Row", children: ["side"] },
    { id: "side", component: "Column", weight: 1, children: ["words", "go"] },
    { id: "words", component: "Text", text: "Ready" },
    { id: "label", component: "Text", text: "Go" },
    { id: "go", component: "Button", child: "label", action: { event: { name: "go" } } },
  ]);
  expect((await box(button(page, "Go"))).width).toBeLessThan(80);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("options that turn from chips to a list draw their radios", async ({ page }, testInfo) => {
  test.skip(!isWebElements(testInfo), "the page updates a `kind-surface` in place");
  const picker = {
    id: "root",
    component: "ChoicePicker",
    label: "Size",
    options: ["S", "M"].map((label) => ({ label, value: label })),
    value: ["M"],
  };
  await show(page, [{ ...picker, displayStyle: "chips" }]);
  const chosen = page.getByRole("radio", { name: "M" });
  expect((await box(chosen)).height).toBe(28);
  await page.locator("kind-surface").evaluate((el, component) => {
    const surface = el as HTMLElement & { data: { messages: unknown[] } };
    const update = { version: "1.0", updateComponents: { surfaceId: "s", components: [component] } };
    surface.data = { messages: [...surface.data.messages, update] };
  }, picker);
  await expect(chosen).toBeChecked();
  expect(await box(chosen)).toMatchObject({ width: 16, height: 16 });
});

for (const name of ["multi-step", "comparison-table", "facts-card", "wrapped-buttons"])
  test(`${name} has no axe violation at 390px, light and dark`, async ({ page }) => {
    await phone(page);
    await design(page, name);
    await page.addStyleTag({ content: "html { background: var(--kind-color-surface); }" });
    await expect(page.locator("[data-slot=kind-surface]")).toBeVisible();
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
      const { violations } = await new AxeBuilder({ page }).include("[data-slot=kind-surface]").analyze();
      expect(violations.map((each) => each.id)).toEqual([]);
    }
  });
